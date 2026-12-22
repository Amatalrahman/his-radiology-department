using Domain.Enums;

namespace AppCore.DTOs.ResponseDto.Appointment;

public sealed class AppointmentResponse
{
    public Guid Id { get; set; }
    public Guid PatientId { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public Guid DoctorId { get; set; }
    public string DoctorName { get; set; } = string.Empty;
    public DateTime StartUtc { get; set; }
    public DateTime EndUtc { get; set; }
    public AppointmentStatus Status { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string? CancellationReason { get; set; }
    public string? CreatedByName { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
    public CalendarSyncResponse CalendarSync { get; set; } = new();
    public IReadOnlyList<AppointmentHistoryResponse> StatusHistory { get; set; } = [];
}

public sealed class CalendarSyncResponse
{
    public CalendarSyncStatus Status { get; set; }
    public string Provider { get; set; } = "GoogleCalendar";
    public string? EventId { get; set; }
    public string? EventUrl { get; set; }
    public CalendarSyncAction? LastAction { get; set; }
    public DateTime? LastSyncedAtUtc { get; set; }
    public string? Error { get; set; }
}

public sealed record AppointmentHistoryResponse(AppointmentStatus Status, DateTime ChangedAtUtc, string ChangedByName, string? Note);
public sealed record AppointmentSlot(DateTime StartUtc, DateTime EndUtc, bool Available);
public sealed record WorkingHoursResponse(Guid Id, DayOfWeek DayOfWeek, TimeOnly StartLocal, TimeOnly EndLocal);
public sealed record DoctorScheduleResponse(string TimeZoneId, int SlotDurationMinutes, IReadOnlyList<WorkingHoursResponse> Hours);
public sealed record TimeOffResponse(Guid Id, DateTime StartUtc, DateTime EndUtc, string? Reason);
public sealed record GoogleConnectionResponse(bool Enabled, bool Connected, bool RequiresReconnection);
public sealed record GoogleAuthorizationResponse(string AuthorizationUrl);
