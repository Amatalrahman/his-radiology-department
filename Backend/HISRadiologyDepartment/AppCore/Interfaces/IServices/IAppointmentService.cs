using AppCore.DTOs.RequestDto.Appointment;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Appointment;
using Domain.Enums;

namespace AppCore.Interfaces.IServices;

public sealed record AppointmentCallerContext(Guid UserId, string Role, string FullName);

public interface IAppointmentService
{
    Task<AppointmentResponse> CreateAsync(CreateAppointmentRequest request, AppointmentCallerContext caller);
    Task<AppointmentResponse> GetByIdAsync(Guid id, AppointmentCallerContext caller);
    Task<PagedResponse<AppointmentResponse>> GetPagedAsync(AppointmentSearchRequest query, AppointmentCallerContext caller);
    Task<AppointmentResponse> RescheduleAsync(Guid id, RescheduleAppointmentRequest request, AppointmentCallerContext caller);
    Task<AppointmentResponse> CancelAsync(Guid id, CancelAppointmentRequest request, AppointmentCallerContext caller);
    Task<AppointmentResponse> UpdateStatusAsync(Guid id, UpdateAppointmentStatusRequest request, AppointmentCallerContext caller);
    Task<AppointmentResponse> RetryCalendarSyncAsync(Guid id, AppointmentCallerContext caller);

    Task<int> CountAsync(AppointmentStatus status);
    Task<int> CountAsync(AppointmentStatus status,DateTime from, DateTime to);
}

public interface IDoctorAvailabilityService
{
    Task<IReadOnlyList<AppointmentSlot>> GetSlotsAsync(Guid doctorId, AvailabilityRequest query, AppointmentCallerContext caller);
    Task<DoctorScheduleResponse> GetWorkingHoursAsync(Guid doctorId, AppointmentCallerContext caller);
    Task<DoctorScheduleResponse> ReplaceWorkingHoursAsync(Guid doctorId, WorkingHoursRequest request, AppointmentCallerContext caller);
    Task<IReadOnlyList<TimeOffResponse>> GetTimeOffAsync(Guid doctorId, AppointmentCallerContext caller);
    Task<TimeOffResponse> AddTimeOffAsync(Guid doctorId, CreateTimeOffRequest request, AppointmentCallerContext caller);
    Task DeleteTimeOffAsync(Guid doctorId, Guid timeOffId, AppointmentCallerContext caller);
    Task ValidateBookingAsync(Guid doctorId, Guid patientId, DateTime startUtc, DateTime endUtc, Guid? ignoreAppointmentId = null);
}

public interface IGoogleCalendarConnectionService
{
    Task<GoogleConnectionResponse> GetStatusAsync(AppointmentCallerContext caller);
    Task<GoogleAuthorizationResponse> ConnectAsync(AppointmentCallerContext caller);
    Task CompleteAuthorizationAsync(string? state, string? code, string? error, CancellationToken cancellationToken = default);
    Task DisconnectAsync(AppointmentCallerContext caller);
}
