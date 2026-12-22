using System.Security.Cryptography;
using System.Text.Json;
using AppCore.Options;
using Domain.Appointments;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Infrastructure.Calendar;

/// <summary>Durably reconciles the latest appointment revision. Leases apply only to calendar exports.</summary>
public sealed class CalendarSyncProcessor(
    ApplicationDbContext db, IGoogleCalendarClient google, IDataProtectionProvider protection,
    IOptions<GoogleCalendarOptions> options, TimeProvider clock)
{
    private readonly IDataProtector _protector = protection.CreateProtector("HISRadiology.GoogleCalendar.Tokens.v1");

    public async Task ProcessAsync(Guid appointmentId, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var leaseId = Guid.NewGuid();
        var syncQuery = db.AppointmentCalendarSync.Where(s => s.AppointmentId == appointmentId);
        var claimed = await syncQuery.Where(s => s.LeaseUntilUtc == null || s.LeaseUntilUtc <= now)
            .ExecuteUpdateAsync(update => update.SetProperty(s => s.LeaseId, leaseId)
                .SetProperty(s => s.LeaseUntilUtc, now.AddMinutes(2)), cancellationToken);
        if (claimed == 0) return;
        try
        {
            var appointment = await db.Appointments.AsNoTracking().Include(a => a.CalendarSync)
                .SingleOrDefaultAsync(a => a.Id == appointmentId, cancellationToken);
            if (appointment?.CalendarSync is not { } sync) return;
            var revision = appointment.CalendarRevision;
            var message = await db.CalendarOutbox.AsNoTracking().Where(m => m.AppointmentId == appointmentId
                && m.Revision == revision && m.ProcessedAtUtc == null && m.NextAttemptAtUtc <= now
                && m.Attempts < options.Value.MaxAttempts).OrderByDescending(m => m.CreatedAtUtc).FirstOrDefaultAsync(cancellationToken);
            if (message is null)
            {
                // Older jobs must never overwrite a newer pending or failed revision.
                await db.CalendarOutbox.Where(m => m.AppointmentId == appointmentId && m.Revision < revision && m.ProcessedAtUtc == null)
                    .ExecuteUpdateAsync(update => update.SetProperty(m => m.ProcessedAtUtc, now), cancellationToken);
                return;
            }
            var connection = await db.GoogleCalendarConnections.AsNoTracking().SingleOrDefaultAsync(c => c.DoctorId == appointment.DoctorId, cancellationToken);
            if (connection is null || connection.RequiresReconnection)
            {
                await syncQuery.Where(s => s.LeaseId == leaseId && s.Appointment.CalendarRevision == revision)
                    .ExecuteUpdateAsync(update => update.SetProperty(s => s.Status, CalendarSyncStatus.NotSynced)
                        .SetProperty(s => s.Error, connection == null ? null : "The doctor must reconnect Google Calendar."), cancellationToken);
                await CompleteMessagesAsync(appointmentId, revision, now, cancellationToken);
                return;
            }

            try
            {
                var accessToken = _protector.Unprotect(connection.ProtectedAccessToken);
                var refreshed = false;
                if (connection.AccessTokenExpiresAtUtc <= now.AddMinutes(1))
                {
                    accessToken = await RefreshAccessAsync(connection, cancellationToken);
                    refreshed = true;
                }

                // Hex IDs satisfy Google's base32hex character restrictions and are stable across retries.
                var eventId = $"{connection.Id:N}{appointment.Id:N}";
                async Task<(string? Url, CalendarSyncAction Action)> ExportAsync(string token)
                {
                    if (appointment.Status == AppointmentStatus.Cancelled)
                    {
                        await google.DeleteEventAsync(token, connection.CalendarId, eventId, cancellationToken);
                        return (null, CalendarSyncAction.Removed);
                    }
                    var result = await google.UpsertEventAsync(token, connection.CalendarId, eventId, appointment, cancellationToken);
                    return (result.EventUrl, result.Created ? CalendarSyncAction.Created : CalendarSyncAction.Updated);
                }
                (string? Url, CalendarSyncAction Action) exported;
                try { exported = await ExportAsync(accessToken); }
                catch (GoogleCalendarException ex) when (ex.RequiresReconnection && !refreshed)
                {
                    // A token can be invalidated before its advertised expiry. Refresh once before requesting reconnection.
                    accessToken = await RefreshAccessAsync(connection, cancellationToken);
                    exported = await ExportAsync(accessToken);
                }
                var eventUrl = exported.Url;
                var action = exported.Action;
                var finished = clock.GetUtcNow().UtcDateTime;
                // A reschedule/cancellation may have been saved while the HTTP request was in flight.
                await syncQuery.Where(s => s.LeaseId == leaseId && s.Appointment.CalendarRevision == revision
                    && db.GoogleCalendarConnections.Any(c => c.Id == connection.Id && !c.RequiresReconnection))
                    .ExecuteUpdateAsync(update => update.SetProperty(s => s.Status, CalendarSyncStatus.Synced)
                        .SetProperty(s => s.ConnectionId, connection.Id).SetProperty(s => s.EventId, eventId)
                        .SetProperty(s => s.EventUrl, eventUrl).SetProperty(s => s.LastAction, action)
                        .SetProperty(s => s.LastSyncedAtUtc, finished).SetProperty(s => s.SyncedRevision, revision)
                        .SetProperty(s => s.Error, (string?)null), cancellationToken);
                await CompleteMessagesAsync(appointmentId, revision, finished, cancellationToken);
            }
            catch (Exception ex) when (ex is GoogleCalendarException or HttpRequestException or CryptographicException or JsonException
                || ex is TaskCanceledException && !cancellationToken.IsCancellationRequested)
            {
                var provider = ex as GoogleCalendarException;
                var reconnect = provider?.RequiresReconnection == true || ex is CryptographicException;
                var retryable = provider?.Retryable ?? ex is HttpRequestException or TaskCanceledException;
                var error = provider?.Message ?? (reconnect ? "Stored Google credentials could not be read. Reconnect Google Calendar." : "Google Calendar is temporarily unavailable.");
                var attempts = message.Attempts + 1;
                var retry = retryable && !reconnect && attempts < options.Value.MaxAttempts;
                if (reconnect)
                    await db.GoogleCalendarConnections.Where(c => c.Id == connection.Id)
                        .ExecuteUpdateAsync(update => update.SetProperty(c => c.RequiresReconnection, true), cancellationToken);
                await syncQuery.Where(s => s.LeaseId == leaseId && s.Appointment.CalendarRevision == revision)
                    .ExecuteUpdateAsync(update => update.SetProperty(s => s.Status, retry ? CalendarSyncStatus.Pending : CalendarSyncStatus.Failed)
                        .SetProperty(s => s.Error, error), cancellationToken);
                await db.CalendarOutbox.Where(m => m.Id == message.Id && m.ProcessedAtUtc == null)
                    .ExecuteUpdateAsync(update => update.SetProperty(m => m.Attempts, attempts).SetProperty(m => m.Error, error)
                        .SetProperty(m => m.NextAttemptAtUtc, now.AddSeconds(Math.Min(900, 30 * Math.Pow(2, attempts - 1))))
                        .SetProperty(m => m.ProcessedAtUtc, retry ? (DateTime?)null : now), cancellationToken);
                await db.CalendarOutbox.Where(m => m.AppointmentId == appointmentId && m.Revision < revision && m.ProcessedAtUtc == null)
                    .ExecuteUpdateAsync(update => update.SetProperty(m => m.ProcessedAtUtc, now), cancellationToken);
            }
        }
        finally
        {
            await syncQuery.Where(s => s.LeaseId == leaseId)
                .ExecuteUpdateAsync(update => update.SetProperty(s => s.LeaseId, (Guid?)null)
                    .SetProperty(s => s.LeaseUntilUtc, (DateTime?)null), CancellationToken.None);
        }
    }

    private Task<int> CompleteMessagesAsync(Guid appointmentId, long revision, DateTime now, CancellationToken cancellationToken) =>
        db.CalendarOutbox.Where(m => m.AppointmentId == appointmentId && m.Revision <= revision && m.ProcessedAtUtc == null)
            .ExecuteUpdateAsync(update => update.SetProperty(m => m.ProcessedAtUtc, now).SetProperty(m => m.Error, (string?)null), cancellationToken);

    private async Task<string> RefreshAccessAsync(GoogleCalendarConnection connection, CancellationToken cancellationToken)
    {
        var tokens = await google.RefreshAsync(_protector.Unprotect(connection.ProtectedRefreshToken), cancellationToken);
        var protectedAccess = _protector.Protect(tokens.AccessToken);
        var protectedRefresh = string.IsNullOrEmpty(tokens.RefreshToken) ? connection.ProtectedRefreshToken : _protector.Protect(tokens.RefreshToken);
        var expires = clock.GetUtcNow().UtcDateTime.AddSeconds(tokens.ExpiresIn);
        await db.GoogleCalendarConnections.Where(c => c.Id == connection.Id && c.ProtectedRefreshToken == connection.ProtectedRefreshToken)
            .ExecuteUpdateAsync(update => update.SetProperty(c => c.ProtectedAccessToken, protectedAccess)
                .SetProperty(c => c.ProtectedRefreshToken, protectedRefresh)
                .SetProperty(c => c.AccessTokenExpiresAtUtc, expires), cancellationToken);
        return tokens.AccessToken;
    }
}
