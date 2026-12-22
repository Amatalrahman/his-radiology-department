using System.Globalization;
using AppCore.Common;
using AppCore.DTOs.RequestDto.Appointment;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Appointment;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Options;
using AppCore.Specifications;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Domain.Patients;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace AppCore.Services;

public sealed class AppointmentService(
    IUnitOfWork unitOfWork, IIdentityAccountService accounts, AppointmentAccess access,
    IDoctorAvailabilityService availability, AppointmentCalendarQueue calendarQueue,
    IOptions<AppointmentOptions> options, TimeProvider clock) : IAppointmentService
{
    public async Task<AppointmentResponse> CreateAsync(CreateAppointmentRequest request, AppointmentCallerContext caller)
    {
        await access.EnsurePatientAsync(request.PatientId, caller);
        if (request.PatientId == Guid.Empty || request.DoctorId == Guid.Empty)
            throw new ValidationException("patientId", "Patient and doctor are required.");
        if (!request.StartUtc.HasValue) throw new ValidationException("startUtc", "A start time is required.");
        new AppointmentTime(options.Value).ValidateDuration(request.DurationMinutes);
        var reason = AppointmentWorkflowRules.RequiredText(request.Reason, "reason", 300);
        var notes = AppointmentWorkflowRules.OptionalText(request.Notes, "notes", 1000);
        var patient = await unitOfWork.Repository<Patient>().GetByIdAsync(request.PatientId)
            ?? throw new NotFoundException("Patient not found.");
        var start = request.StartUtc.Value.UtcDateTime;
        var end = start.AddMinutes(request.DurationMinutes);
        await availability.ValidateBookingAsync(request.DoctorId, patient.Id, start, end);
        var doctor = await unitOfWork.Repository<Doctor>().GetByIdAsync(request.DoctorId)
            ?? throw new NotFoundException("Doctor not found.");
        var appointment = new Appointment
        {
            PatientId = patient.Id, Patient = patient, DoctorId = doctor.Id, Doctor = doctor,
            StartUtc = start, EndUtc = end, Reason = reason, Notes = notes,
            CreatedByUserId = caller.UserId, CreatedAtUtc = clock.GetUtcNow().UtcDateTime
        };
        await unitOfWork.Repository<Appointment>().AddAsync(appointment);
        await AddHistoryAsync(appointment, caller, "Booked");
        await calendarQueue.EnqueueAsync(appointment);
        await unitOfWork.SaveChangesAsync();
        return (await MapAsync([appointment], caller)).Single();
    }

    public async Task<AppointmentResponse> GetByIdAsync(Guid id, AppointmentCallerContext caller)
    {
        var appointment = await LoadVisibleAsync(id, caller);
        return (await MapAsync([appointment], caller)).Single();
    }

    public async Task<PagedResponse<AppointmentResponse>> GetPagedAsync(AppointmentSearchRequest query, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireKnownRole(caller);
        if (query.Status.HasValue && !Enum.IsDefined(query.Status.Value))
            throw new ValidationException("status", "Choose a valid appointment status.");
        if (query.From.HasValue && query.To.HasValue && query.To <= query.From)
            throw new ValidationException("to", "The end must be after the start.");
        var spec = new AppointmentSpecification(query, caller.Role, caller.UserId);
        var repo = unitOfWork.Repository<Appointment>();
        var items = await repo.ListAsync(spec);
        var total = await repo.CountAsync(spec);
        return new PagedResponse<AppointmentResponse>
        { Items = await MapAsync(items, caller), Page = query.Page, PageSize = query.PageSize, TotalCount = total };
    }

    public async Task<AppointmentResponse> RescheduleAsync(Guid id, RescheduleAppointmentRequest request, AppointmentCallerContext caller)
    {
        var appointment = await LoadVisibleAsync(id, caller);
        await access.EnsurePatientAsync(appointment.PatientId, caller);
        EnsureMovable(appointment);
        if (!request.StartUtc.HasValue) throw new ValidationException("startUtc", "A start time is required.");
        new AppointmentTime(options.Value).ValidateDuration(request.DurationMinutes);
        var start = request.StartUtc.Value.UtcDateTime;
        var end = start.AddMinutes(request.DurationMinutes);
        await availability.ValidateBookingAsync(appointment.DoctorId, appointment.PatientId, start, end, appointment.Id);
        appointment.StartUtc = start;
        appointment.EndUtc = end;
        appointment.UpdatedAtUtc = clock.GetUtcNow().UtcDateTime;
        await AddHistoryAsync(appointment, caller, $"Rescheduled to {start:O}");
        await calendarQueue.EnqueueAsync(appointment);
        await unitOfWork.SaveChangesAsync();
        return (await MapAsync([appointment], caller)).Single();
    }

    public async Task<AppointmentResponse> CancelAsync(Guid id, CancelAppointmentRequest request, AppointmentCallerContext caller)
    {
        var appointment = await LoadVisibleAsync(id, caller);
        await access.EnsurePatientAsync(appointment.PatientId, caller);
        EnsureMovable(appointment);
        var reason = AppointmentWorkflowRules.RequiredText(request.Reason, "reason", 500);
        appointment.Status = AppointmentStatus.Cancelled;
        appointment.CancellationReason = reason;
        appointment.UpdatedAtUtc = clock.GetUtcNow().UtcDateTime;
        await AddHistoryAsync(appointment, caller, reason);
        await calendarQueue.EnqueueAsync(appointment);
        await unitOfWork.SaveChangesAsync();
        return (await MapAsync([appointment], caller)).Single();
    }

    public async Task<AppointmentResponse> UpdateStatusAsync(Guid id, UpdateAppointmentStatusRequest request, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireStaff(caller);
        if (!request.Status.HasValue || !Enum.IsDefined(request.Status.Value))
            throw new ValidationException("status", "Choose a valid appointment status.");
        // Cancellation always follows the same permission, timing, and reason checks.
        if (request.Status.Value == AppointmentStatus.Cancelled)
            return await CancelAsync(id, new CancelAppointmentRequest { Reason = request.Note ?? string.Empty }, caller);
        var appointment = await LoadVisibleAsync(id, caller);
        var target = request.Status.Value;
        if (!AppointmentWorkflowRules.CanTransition(appointment.Status, target))
            throw new ConflictException($"An appointment that is {appointment.Status} cannot become {target}.");
        var note = AppointmentWorkflowRules.OptionalText(request.Note, "note", 500);
        var now = clock.GetUtcNow().UtcDateTime;
        if (target == AppointmentStatus.CheckedIn && now < appointment.StartUtc)
            throw new ConflictException("Check-in is available at or after the appointment start time.");
        if (target == AppointmentStatus.NoShow && now < appointment.EndUtc)
            throw new ConflictException("No-show can only be recorded after the appointment has ended.");
        if (target == AppointmentStatus.Scheduled)
        {
            note = AppointmentWorkflowRules.RequiredText(note, "note", 500, 3);
            // Reopening a past no-show is permitted; recheck conflicts without requiring a future booking.
            if (await unitOfWork.Repository<Appointment>().AnyAsync(a => a.Id != appointment.Id
                && a.Status != AppointmentStatus.Cancelled && a.Status != AppointmentStatus.NoShow
                && (a.DoctorId == appointment.DoctorId || a.PatientId == appointment.PatientId)
                && a.StartUtc < appointment.EndUtc && a.EndUtc > appointment.StartUtc))
                throw new ConflictException("The original appointment slot is already occupied.");
        }
        appointment.Status = target;
        appointment.UpdatedAtUtc = now;
        await AddHistoryAsync(appointment, caller, note);
        await unitOfWork.SaveChangesAsync();
        return (await MapAsync([appointment], caller)).Single();
    }

    public async Task<AppointmentResponse> RetryCalendarSyncAsync(Guid id, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireStaff(caller);
        var appointment = await LoadVisibleAsync(id, caller);
        await calendarQueue.EnqueueAsync(appointment);
        await unitOfWork.SaveChangesAsync();
        return (await MapAsync([appointment], caller)).Single();
    }

    public async Task<int>  CountAsync(AppointmentStatus status)
    {
        return await unitOfWork.Repository<Appointment>().CountAsync(a=>a.Status==status);
    }

    public async Task<List<CountGraphResponseDto>> CountAsync(
        AppointmentStatus status, DateOnly from, DateOnly to)
    {
        if (to < from) throw new ValidationException("to", "The end date cannot be before the start date.");
        var time = new AppointmentTime(options.Value);
        var fromUtc = time.DayStartUtc(from);
        var toUtc = time.DayStartUtc(to.AddDays(1));

        var starts = await unitOfWork.Repository<Appointment>()
            .QuerySync()
            .Where(a => a.Status == status
                && a.StartUtc >= fromUtc
                && a.StartUtc < toUtc)
            .Select(a => a.StartUtc)
            .ToListAsync();

        // Grouped here rather than in SQL: a visit just after midnight in Cairo is still the previous day in UTC.
        return starts
            .GroupBy(time.LocalDate)
            .OrderBy(group => group.Key)
            .Select(group => new CountGraphResponseDto
            {
                Date = group.Key.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                Count = group.Count()
            }).ToList();
    }

    public async Task<List<CountByResponseDto>> CountByStatusAsync(DateTimeOffset? from, DateTimeOffset? to)
    {
        var query = unitOfWork.Repository<Appointment>().QuerySync();
        if (from.HasValue)
        {
            var fromUtc = from.Value.UtcDateTime;
            query = query.Where(a => a.StartUtc >= fromUtc);
        }
        if (to.HasValue)
        {
            var toUtc = to.Value.UtcDateTime;
            query = query.Where(a => a.StartUtc < toUtc);
        }

        var result = await query.GroupBy(a => a.Status)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToListAsync();
        return result.OrderBy(group => group.Key)
            .Select(group => new CountByResponseDto(group.Key.ToString(), group.Count)).ToList();
    }

    private async Task<Appointment> LoadVisibleAsync(Guid id, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireKnownRole(caller);
        var appointment = await unitOfWork.Repository<Appointment>().GetEntityWithSpecAsync(new AppointmentSpecification(id))
            ?? throw new NotFoundException("Appointment not found.");
        await access.EnsureVisibleAsync(appointment, caller);
        return appointment;
    }

    private void EnsureMovable(Appointment appointment)
    {
        if (!AppointmentWorkflowRules.CanMoveTime(appointment.Status))
            throw new ConflictException($"A {appointment.Status} appointment cannot be cancelled or rescheduled.");
        if (appointment.StartUtc <= clock.GetUtcNow().UtcDateTime)
            throw new ConflictException("Only future appointments can be cancelled or rescheduled.");
    }

    private async Task AddHistoryAsync(Appointment appointment, AppointmentCallerContext caller, string? note)
    {
        var history = new AppointmentHistory
        { AppointmentId = appointment.Id, Status = appointment.Status, ChangedAtUtc = clock.GetUtcNow().UtcDateTime, ChangedByUserId = caller.UserId, Note = note };
        appointment.StatusHistory.Add(history);
        await unitOfWork.Repository<AppointmentHistory>().AddAsync(history);
    }

    private async Task<IReadOnlyList<AppointmentResponse>> MapAsync(IReadOnlyList<Appointment> appointments, AppointmentCallerContext caller)
    {
        var userIds = appointments.SelectMany(a => a.StatusHistory.Select(h => h.ChangedByUserId).Append(a.CreatedByUserId))
            .Where(id => id.HasValue).Select(id => id!.Value).Distinct();
        var names = await accounts.GetFullNamesAsync(userIds);
        string Name(Guid? id) => id.HasValue && names.TryGetValue(id.Value, out var name) ? name
            : id == caller.UserId ? caller.FullName : "System";
        return appointments.Select(a => new AppointmentResponse
        {
            Id = a.Id, PatientId = a.PatientId, PatientName = a.Patient.FullName,
            DoctorId = a.DoctorId, DoctorName = a.Doctor.FullName, StartUtc = a.StartUtc, EndUtc = a.EndUtc,
            Status = a.Status, Reason = a.Reason, Notes = a.Notes, CancellationReason = a.CancellationReason,
            CreatedByName = a.CreatedByUserId.HasValue ? Name(a.CreatedByUserId) : null,
            CreatedAtUtc = a.CreatedAtUtc, UpdatedAtUtc = a.UpdatedAtUtc,
            StatusHistory = a.StatusHistory.OrderBy(h => h.ChangedAtUtc).ThenBy(h => h.Id)
                .Select(h => new AppointmentHistoryResponse(h.Status, h.ChangedAtUtc, Name(h.ChangedByUserId), h.Note)).ToList(),
            CalendarSync = a.CalendarSync is { } sync ? new CalendarSyncResponse
            {
                Status = sync.Status, EventId = sync.EventId, EventUrl = sync.EventUrl,
                LastAction = sync.LastAction, LastSyncedAtUtc = sync.LastSyncedAtUtc, Error = sync.Error
            } : new CalendarSyncResponse()
        }).ToList();
    }
}
