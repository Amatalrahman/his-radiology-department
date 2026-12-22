using AppCore.Common;
using AppCore.DTOs.RequestDto.Appointment;
using AppCore.DTOs.ResponseDto.Appointment;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Options;
using AppCore.Specifications;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Microsoft.Extensions.Options;

namespace AppCore.Services;

public sealed class DoctorAvailabilityService(
    IUnitOfWork unitOfWork, IIdentityAccountService accounts, AppointmentAccess access,
    IOptions<AppointmentOptions> options, TimeProvider clock) : IDoctorAvailabilityService
{
    private readonly AppointmentTime _time = new(options.Value);

    private async Task<Doctor> GetBookableDoctorAsync(Guid doctorId)
    {
        var doctor = await unitOfWork.Repository<Doctor>().GetByIdAsync(doctorId)
            ?? throw new NotFoundException("Doctor not found.");
        if (!doctor.ApplicationUserId.HasValue || await accounts.GetRoleAsync(doctor.ApplicationUserId.Value) != Roles.ReferringPhysician)
            throw new ValidationException("doctorId", "Appointments require a doctor linked to a ReferringPhysician account.");
        return doctor;
    }

    public async Task ValidateBookingAsync(Guid doctorId, Guid patientId, DateTime startUtc, DateTime endUtc, Guid? ignoreAppointmentId = null)
    {
        await GetBookableDoctorAsync(doctorId);
        if (startUtc <= clock.GetUtcNow().UtcDateTime)
            throw new ValidationException("startUtc", "Choose a future start time.");
        _time.ValidateDuration((int)(endUtc - startUtc).TotalMinutes);
        var hours = await GetHoursAsync(doctorId);
        if (!_time.FitsHours(startUtc, endUtc, hours))
            throw new ConflictException("That time does not fit the doctor's working hours or slot boundaries.");
        if (await unitOfWork.Repository<DoctorTimeOff>().AnyAsync(t => t.DoctorId == doctorId && t.StartUtc < endUtc && t.EndUtc > startUtc))
            throw new ConflictException("The doctor is unavailable at that time.");
        // Deliberately a service query followed by the caller's normal SaveChangesAsync.
        await EnsureNoAppointmentOverlapAsync(doctorId, patientId, startUtc, endUtc, ignoreAppointmentId);
    }

    private async Task EnsureNoAppointmentOverlapAsync(Guid doctorId, Guid patientId, DateTime start, DateTime end, Guid? ignore)
    {
        if (await unitOfWork.Repository<Appointment>().AnyAsync(a => a.Id != ignore
            && a.Status != AppointmentStatus.Cancelled && a.Status != AppointmentStatus.NoShow
            && (a.DoctorId == doctorId || a.PatientId == patientId) && a.StartUtc < end && a.EndUtc > start))
            throw new ConflictException("The doctor or patient already has an appointment at that time.");
    }

    public async Task<IReadOnlyList<AppointmentSlot>> GetSlotsAsync(Guid doctorId, AvailabilityRequest query, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireKnownRole(caller);
        await GetBookableDoctorAsync(doctorId);
        _time.ValidateDuration(query.DurationMinutes);
        if (!query.FromUtc.HasValue || !query.ToUtc.HasValue || query.ToUtc <= query.FromUtc
            || query.ToUtc.Value - query.FromUtc.Value > TimeSpan.FromDays(14))
            throw new ValidationException("fromUtc", "Provide an increasing date range of no more than 14 days.");
        if (query.IgnoreAppointmentId.HasValue)
        {
            var ignored = await unitOfWork.Repository<Appointment>().GetByIdAsync(query.IgnoreAppointmentId.Value)
                ?? throw new NotFoundException("Appointment not found.");
            await access.EnsureVisibleAsync(ignored, caller);
            if (ignored.DoctorId != doctorId) throw new ValidationException("ignoreAppointmentId", "Appointment belongs to a different doctor.");
        }
        var from = query.FromUtc.Value.UtcDateTime;
        var to = query.ToUtc.Value.UtcDateTime;
        var hours = await GetHoursAsync(doctorId);
        var busy = await unitOfWork.Repository<Appointment>().ListAsync(new SchedulingSpecification<Appointment>(a =>
            a.DoctorId == doctorId && a.Id != query.IgnoreAppointmentId
            && a.Status != AppointmentStatus.Cancelled && a.Status != AppointmentStatus.NoShow
            && a.StartUtc < to && a.EndUtc > from));
        var timeOff = await unitOfWork.Repository<DoctorTimeOff>().ListAsync(new SchedulingSpecification<DoctorTimeOff>(t =>
            t.DoctorId == doctorId && t.StartUtc < to && t.EndUtc > from));
        var now = clock.GetUtcNow().UtcDateTime;
        return _time.GenerateSlots(from, to, hours).Select(s => new AppointmentSlot(s.StartUtc, s.EndUtc,
            s.StartUtc > now && !busy.Any(a => a.StartUtc < s.EndUtc && a.EndUtc > s.StartUtc)
            && !timeOff.Any(t => t.StartUtc < s.EndUtc && t.EndUtc > s.StartUtc))).OrderBy(s => s.StartUtc).ToList();
    }

    public async Task<DoctorScheduleResponse> GetWorkingHoursAsync(Guid doctorId, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireStaff(caller);
        await GetBookableDoctorAsync(doctorId);
        return ToSchedule(await GetHoursAsync(doctorId));
    }

    public async Task<DoctorScheduleResponse> ReplaceWorkingHoursAsync(Guid doctorId, WorkingHoursRequest request, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireStaff(caller);
        await GetBookableDoctorAsync(doctorId);
        if (request.Hours is null || request.Hours.Count > 35 || request.Hours.Any(h => h is null))
            throw new ValidationException("hours", "Provide up to 35 weekly working windows.");
        var proposed = request.Hours.Select(h => new DoctorWorkingHours
        { DoctorId = doctorId, DayOfWeek = h.DayOfWeek, StartLocal = h.StartLocal, EndLocal = h.EndLocal }).ToList();
        if (proposed.Any(h => !Enum.IsDefined(h.DayOfWeek) || h.StartLocal >= h.EndLocal
            || h.StartLocal.Ticks % TimeSpan.TicksPerMinute != 0 || h.EndLocal.Ticks % TimeSpan.TicksPerMinute != 0))
            throw new ValidationException("hours", "Use valid weekdays and increasing times at minute precision; split overnight hours by day.");
        foreach (var day in proposed.GroupBy(h => h.DayOfWeek))
        {
            var windows = day.OrderBy(h => h.StartLocal).ToList();
            if (windows.Zip(windows.Skip(1)).Any(pair => pair.First.EndLocal > pair.Second.StartLocal))
                throw new ValidationException("hours", "Weekly working windows cannot overlap.");
        }
        var now = clock.GetUtcNow().UtcDateTime;
        var future = await unitOfWork.Repository<Appointment>().ListAsync(new SchedulingSpecification<Appointment>(a =>
            a.DoctorId == doctorId && a.EndUtc > now && a.Status != AppointmentStatus.Cancelled && a.Status != AppointmentStatus.NoShow));
        if (future.Any(a => !_time.FitsHours(a.StartUtc, a.EndUtc, proposed)))
            throw new ConflictException("These hours would invalidate an existing appointment. Reschedule it first.");
        var repo = unitOfWork.Repository<DoctorWorkingHours>();
        foreach (var existing in await GetHoursAsync(doctorId))
            repo.Delete((await repo.GetByIdAsync(existing.Id))!);
        foreach (var window in proposed) await repo.AddAsync(window);
        await unitOfWork.SaveChangesAsync();
        return ToSchedule(proposed);
    }

    public async Task<IReadOnlyList<TimeOffResponse>> GetTimeOffAsync(Guid doctorId, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireStaff(caller);
        await GetBookableDoctorAsync(doctorId);
        var entries = await unitOfWork.Repository<DoctorTimeOff>().ListAsync(new SchedulingSpecification<DoctorTimeOff>(t => t.DoctorId == doctorId));
        return entries.OrderBy(t => t.StartUtc).Select(ToTimeOff).ToList();
    }

    public async Task<TimeOffResponse> AddTimeOffAsync(Guid doctorId, CreateTimeOffRequest request, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireStaff(caller);
        await GetBookableDoctorAsync(doctorId);
        if (!request.StartUtc.HasValue || !request.EndUtc.HasValue || request.EndUtc <= request.StartUtc)
            throw new ValidationException("endUtc", "Provide an end time after the start time.");
        if (request.EndUtc.Value.UtcDateTime <= clock.GetUtcNow().UtcDateTime)
            throw new ValidationException("endUtc", "Time off must end in the future.");
        var start = request.StartUtc.Value.UtcDateTime;
        var end = request.EndUtc.Value.UtcDateTime;
        var reason = AppointmentWorkflowRules.OptionalText(request.Reason, "reason", 500);
        if (await unitOfWork.Repository<Appointment>().AnyAsync(a => a.DoctorId == doctorId
            && a.Status != AppointmentStatus.Cancelled && a.Status != AppointmentStatus.NoShow
            && a.StartUtc < end && a.EndUtc > start))
            throw new ConflictException("Time off overlaps an appointment. Reschedule the appointment first.");
        var entry = new DoctorTimeOff { DoctorId = doctorId, StartUtc = start, EndUtc = end, Reason = reason };
        await unitOfWork.Repository<DoctorTimeOff>().AddAsync(entry);
        await unitOfWork.SaveChangesAsync();
        return ToTimeOff(entry);
    }

    public async Task DeleteTimeOffAsync(Guid doctorId, Guid timeOffId, AppointmentCallerContext caller)
    {
        AppointmentAccess.RequireStaff(caller);
        var entry = await unitOfWork.Repository<DoctorTimeOff>().GetByIdAsync(timeOffId);
        if (entry is null || entry.DoctorId != doctorId) throw new NotFoundException("Time off not found.");
        unitOfWork.Repository<DoctorTimeOff>().Delete(entry);
        await unitOfWork.SaveChangesAsync();
    }

    private Task<IReadOnlyList<DoctorWorkingHours>> GetHoursAsync(Guid doctorId) =>
        unitOfWork.Repository<DoctorWorkingHours>().ListAsync(new SchedulingSpecification<DoctorWorkingHours>(h => h.DoctorId == doctorId));

    private DoctorScheduleResponse ToSchedule(IEnumerable<DoctorWorkingHours> hours) => new(_time.Zone.Id, _time.DurationMinutes,
        hours.OrderBy(h => h.DayOfWeek).ThenBy(h => h.StartLocal).Select(h => new WorkingHoursResponse(h.Id, h.DayOfWeek, h.StartLocal, h.EndLocal)).ToList());

    private static TimeOffResponse ToTimeOff(DoctorTimeOff entry) => new(entry.Id, entry.StartUtc, entry.EndUtc, entry.Reason);
}
