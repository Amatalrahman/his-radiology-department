using Domain.Enums;

namespace Domain.Appointments;

public class AppointmentHistory : BaseEntity
{
    public Guid AppointmentId { get; set; }
    public AppointmentStatus Status { get; set; }
    public DateTime ChangedAtUtc { get; set; }
    public Guid? ChangedByUserId { get; set; }
    public string? Note { get; set; }
    public Appointment Appointment { get; set; } = null!;
}
