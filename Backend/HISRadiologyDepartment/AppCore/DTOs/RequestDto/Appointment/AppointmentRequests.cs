using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace AppCore.DTOs.RequestDto.Appointment;

public class CreateAppointmentRequest
{
    public Guid PatientId { get; set; }
    public Guid DoctorId { get; set; }
    [Required] public DateTimeOffset? StartUtc { get; set; }
    public int DurationMinutes { get; set; } = 30;
    [Required, MaxLength(300)] public string Reason { get; set; } = string.Empty;
    [MaxLength(1000)] public string? Notes { get; set; }
}

public class RescheduleAppointmentRequest
{
    [Required] public DateTimeOffset? StartUtc { get; set; }
    public int DurationMinutes { get; set; } = 30;
}

public class CancelAppointmentRequest
{
    [Required, MaxLength(500)] public string Reason { get; set; } = string.Empty;
}

public class UpdateAppointmentStatusRequest
{
    [Required] public AppointmentStatus? Status { get; set; }
    [MaxLength(500)] public string? Note { get; set; }
}

public class AppointmentSearchRequest : PagedRequest
{
    public DateTimeOffset? From { get; set; }
    public DateTimeOffset? To { get; set; }
    public Guid? DoctorId { get; set; }
    public Guid? PatientId { get; set; }
    public AppointmentStatus? Status { get; set; }
}

public class AvailabilityRequest
{
    [Required] public DateTimeOffset? FromUtc { get; set; }
    [Required] public DateTimeOffset? ToUtc { get; set; }
    public int DurationMinutes { get; set; } = 30;
    public Guid? IgnoreAppointmentId { get; set; }
}

public class WorkingHoursRequest
{
    public List<WorkingHoursInput> Hours { get; set; } = [];
}

public class WorkingHoursInput
{
    public DayOfWeek DayOfWeek { get; set; }
    public TimeOnly StartLocal { get; set; }
    public TimeOnly EndLocal { get; set; }
}

public class CreateTimeOffRequest
{
    [Required] public DateTimeOffset? StartUtc { get; set; }
    [Required] public DateTimeOffset? EndUtc { get; set; }
    [MaxLength(500)] public string? Reason { get; set; }
}
