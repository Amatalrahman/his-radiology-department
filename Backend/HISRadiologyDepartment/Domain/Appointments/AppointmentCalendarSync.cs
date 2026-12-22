using Domain.Enums;

namespace Domain.Appointments;

public class AppointmentCalendarSync : BaseEntity
{
    public Guid AppointmentId { get; set; }
    public CalendarSyncStatus Status { get; set; }
    public Guid? ConnectionId { get; set; }
    public string? EventId { get; set; }
    public string? EventUrl { get; set; }
    public CalendarSyncAction? LastAction { get; set; }
    public DateTime? LastSyncedAtUtc { get; set; }
    public string? Error { get; set; }
    public long SyncedRevision { get; set; }
    // A worker lease coordinates exports only; booking uses ordinary service queries.
    public Guid? LeaseId { get; set; }
    public DateTime? LeaseUntilUtc { get; set; }
    public Appointment Appointment { get; set; } = null!;
}

public class CalendarOutboxMessage : BaseEntity
{
    public Guid AppointmentId { get; set; }
    public long Revision { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime NextAttemptAtUtc { get; set; } = DateTime.UtcNow;
    public int Attempts { get; set; }
    public DateTime? ProcessedAtUtc { get; set; }
    public string? Error { get; set; }
    public Appointment Appointment { get; set; } = null!;
}
