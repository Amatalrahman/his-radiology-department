using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AppCore.Common;
using AppCore.DTOs.ResponseDto.Appointment;
using AppCore.Interfaces.IServices;
using AppCore.Options;
using AppCore.Services;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Infrastructure.Calendar;

public sealed class GoogleCalendarConnectionService(
    ApplicationDbContext db, IGoogleCalendarClient google, IDataProtectionProvider protection,
    AppointmentCalendarQueue queue, IOptions<GoogleCalendarOptions> options, TimeProvider clock) : IGoogleCalendarConnectionService
{
    private readonly IDataProtector _protector = protection.CreateProtector("HISRadiology.GoogleCalendar.Tokens.v1");

    public async Task<GoogleConnectionResponse> GetStatusAsync(AppointmentCallerContext caller)
    {
        var doctor = await DoctorAsync(caller);
        var connection = await db.GoogleCalendarConnections.AsNoTracking().SingleOrDefaultAsync(c => c.DoctorId == doctor.Id);
        return new(options.Value.Enabled, connection is not null, connection?.RequiresReconnection ?? false);
    }

    public async Task<GoogleAuthorizationResponse> ConnectAsync(AppointmentCallerContext caller)
    {
        var doctor = await DoctorAsync(caller);
        EnsureConfigured();
        var now = clock.GetUtcNow().UtcDateTime;
        var state = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        var verifier = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        // Remove expired/used authorizations so repeated connection attempts do not accumulate indefinitely.
        var old = await db.GoogleCalendarAuthorizations.Where(a => a.DoctorId == doctor.Id && (a.ExpiresAtUtc <= now || a.ConsumedAtUtc != null)).ToListAsync();
        db.GoogleCalendarAuthorizations.RemoveRange(old);
        db.GoogleCalendarAuthorizations.Add(new GoogleCalendarAuthorization
        {
            DoctorId = doctor.Id, StateDigest = Digest(state), ProtectedCodeVerifier = _protector.Protect(verifier),
            ExpiresAtUtc = now.AddMinutes(10)
        });
        await db.SaveChangesAsync();
        return new GoogleAuthorizationResponse(QueryHelpers.AddQueryString("https://accounts.google.com/o/oauth2/v2/auth", new Dictionary<string, string?>
        {
            ["client_id"] = options.Value.ClientId, ["redirect_uri"] = options.Value.RedirectUri,
            ["response_type"] = "code", ["scope"] = GoogleCalendarClient.Scope,
            ["access_type"] = "offline", ["prompt"] = "consent", ["state"] = state,
            ["code_challenge"] = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier))),
            ["code_challenge_method"] = "S256"
        }));
    }

    public async Task CompleteAuthorizationAsync(string? state, string? code, string? error, CancellationToken cancellationToken = default)
    {
        EnsureConfigured();
        if (string.IsNullOrWhiteSpace(state) || state.Length > 256)
            throw new ValidationException("state", "Invalid Google authorization state.");
        var digest = Digest(state);
        var authorization = await db.GoogleCalendarAuthorizations.SingleOrDefaultAsync(a => a.StateDigest == digest, cancellationToken);
        var now = clock.GetUtcNow().UtcDateTime;
        if (authorization is null || authorization.ConsumedAtUtc.HasValue || authorization.ExpiresAtUtc <= now)
            throw new ValidationException("state", "Google authorization expired or has already been used. Start again.");
        authorization.ConsumedAtUtc = now;
        try { await db.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateConcurrencyException) { throw new ValidationException("state", "Google authorization has already been used."); }
        if (error is not null || string.IsNullOrWhiteSpace(code))
            throw new ValidationException("code", "Google authorization was declined. Start again to connect.");

        GoogleTokens tokens;
        try { tokens = await google.ExchangeCodeAsync(code, _protector.Unprotect(authorization.ProtectedCodeVerifier), cancellationToken); }
        catch (Exception ex) when (ex is GoogleCalendarException or HttpRequestException or TaskCanceledException or CryptographicException or JsonException)
        { throw new ConflictException("Google authorization could not be completed. Start the connection again."); }
        if (string.IsNullOrWhiteSpace(tokens.RefreshToken))
            throw new ConflictException("Google did not grant offline access. Start again and allow calendar access.");
        var connection = await db.GoogleCalendarConnections.SingleOrDefaultAsync(c => c.DoctorId == authorization.DoctorId, cancellationToken);
        if (connection is null)
        {
            connection = new GoogleCalendarConnection { DoctorId = authorization.DoctorId };
            db.GoogleCalendarConnections.Add(connection);
        }
        connection.ProtectedAccessToken = _protector.Protect(tokens.AccessToken);
        connection.ProtectedRefreshToken = _protector.Protect(tokens.RefreshToken);
        connection.AccessTokenExpiresAtUtc = now.AddSeconds(tokens.ExpiresIn);
        connection.ConnectedAtUtc = now;
        connection.RequiresReconnection = false;
        // Persist credentials first so the application queue can resolve the connection through its repository.
        await db.SaveChangesAsync(cancellationToken);
        var appointments = await db.Appointments.Include(a => a.CalendarSync).Where(a => a.DoctorId == connection.DoctorId && a.EndUtc > now).ToListAsync(cancellationToken);
        foreach (var appointment in appointments) await queue.EnqueueAsync(appointment);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task DisconnectAsync(AppointmentCallerContext caller)
    {
        var doctor = await DoctorAsync(caller);
        var connection = await db.GoogleCalendarConnections.SingleOrDefaultAsync(c => c.DoctorId == doctor.Id);
        var authorizations = await db.GoogleCalendarAuthorizations.Where(a => a.DoctorId == doctor.Id).ToListAsync();
        db.GoogleCalendarAuthorizations.RemoveRange(authorizations);
        if (connection is not null)
        {
            // Exports remain in Google by design. Remove credentials even when Google's revoke endpoint is down.
            var token = connection.ProtectedRefreshToken;
            db.GoogleCalendarConnections.Remove(connection);
            var pending = await db.AppointmentCalendarSync.Where(s => s.Appointment.DoctorId == doctor.Id).ToListAsync();
            foreach (var sync in pending) { sync.Status = CalendarSyncStatus.NotSynced; sync.Error = null; }
            var jobs = await db.CalendarOutbox.Where(m => m.Appointment.DoctorId == doctor.Id && m.ProcessedAtUtc == null).ToListAsync();
            foreach (var job in jobs) job.ProcessedAtUtc = clock.GetUtcNow().UtcDateTime;
            await db.SaveChangesAsync();
            try { await google.RevokeAsync(_protector.Unprotect(token), CancellationToken.None); }
            catch (Exception ex) when (ex is GoogleCalendarException or HttpRequestException or TaskCanceledException or CryptographicException) { }
        }
        else await db.SaveChangesAsync();
    }

    private async Task<Doctor> DoctorAsync(AppointmentCallerContext caller)
    {
        if (caller.Role is not (Roles.ReferringPhysician or Roles.Radiologist)) throw new ForbiddenException("Only doctors can connect a Google Calendar.");
        return await db.Doctors.SingleOrDefaultAsync(d => d.ApplicationUserId == caller.UserId)
            ?? throw new ForbiddenException("No doctor record is linked to this account.");
    }

    private void EnsureConfigured()
    {
        var value = options.Value;
        if (!value.Enabled || string.IsNullOrWhiteSpace(value.ClientId) || string.IsNullOrWhiteSpace(value.ClientSecret)
            || !Uri.TryCreate(value.RedirectUri, UriKind.Absolute, out var redirect) || redirect.Scheme != "https" && !redirect.IsLoopback)
            throw new ConflictException("Google Calendar integration is not configured.");
    }

    private static string Digest(string state) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(state)));
}
