using Domain.Doctors;
using Domain.Patients;
using Domain.Enums;

namespace Domain.Appointments;

public class Appointment : BaseEntity
{
    public Guid PatientId { get; set; }
    public Guid DoctorId { get; set; }
    public DateTime StartUtc { get; set; }
    public DateTime EndUtc { get; set; }
    public AppointmentStatus Status { get; set; } = AppointmentStatus.Scheduled;
    public string Reason { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string? CancellationReason { get; set; }
    public Guid? CreatedByUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }
    public long CalendarRevision { get; set; }
    public AppointmentCalendarSync? CalendarSync { get; set; }
    public ICollection<AppointmentHistory> StatusHistory { get; set; } = new List<AppointmentHistory>();

    public Patient Patient { get; set; } = null!;
    public Doctor Doctor { get; set; } = null!;
}
