using AppCore.Interfaces.IRepositories;
using AppCore.Options;
using Domain.Appointments;
using Domain.Enums;
using Microsoft.Extensions.Options;

namespace AppCore.Services;

public sealed class AppointmentCalendarQueue(IUnitOfWork unitOfWork, IOptions<GoogleCalendarOptions> options, TimeProvider clock)
{
    // The caller saves this together with the appointment and its history.
    public async Task EnqueueAsync(Appointment appointment)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var connection = await unitOfWork.Repository<GoogleCalendarConnection>().FirstOrDefaultAsync(c => c.DoctorId == appointment.DoctorId);
        var canSync = options.Value.Enabled && connection is { RequiresReconnection: false };
        var sync = appointment.CalendarSync;
        if (sync is null)
        {
            sync = new AppointmentCalendarSync { AppointmentId = appointment.Id };
            appointment.CalendarSync = sync;
            await unitOfWork.Repository<AppointmentCalendarSync>().AddAsync(sync);
        }
        appointment.CalendarRevision++;
        sync.Status = canSync ? CalendarSyncStatus.Pending : CalendarSyncStatus.NotSynced;
        sync.Error = connection?.RequiresReconnection == true ? "The doctor must reconnect Google Calendar." : null;
        await unitOfWork.Repository<CalendarOutboxMessage>().AddAsync(new CalendarOutboxMessage
        {
            AppointmentId = appointment.Id,
            Revision = appointment.CalendarRevision,
            CreatedAtUtc = now,
            NextAttemptAtUtc = now,
            ProcessedAtUtc = canSync ? null : now
        });
    }
}
