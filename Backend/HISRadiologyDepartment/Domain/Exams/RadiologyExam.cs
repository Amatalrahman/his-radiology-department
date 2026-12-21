using Domain.Doctors;
using Domain.Enums;
using Domain.Patients;

namespace Domain.Exams;

public class RadiologyExam : BaseEntity
{
    public Guid PatientId { get; set; }
    public Guid RequestedById { get; set; }
    public Guid? AssignedRadiologistId { get; set; }

    public ExamModality Modality { get; set; }
    public string BodyPart { get; set; } = string.Empty;
    public string ClinicalIndication { get; set; } = string.Empty;
    public ExamPriority Priority { get; set; }

    /// <summary>
    /// Optional reference to the originating appointment (Member 2).
    /// No FK constraint yet because the Appointment entity is not in this branch.
    /// </summary>
    public Guid? SourceAppointmentId { get; set; }

    public ExamStatus Status { get; set; } = ExamStatus.Pending;
    public DateTime RequestedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ScheduledAtUtc { get; set; }

    /// <summary>
    /// Optimistic concurrency token rotated on every state transition, assignment, or claim.
    /// Portable across PostgreSQL and in-memory/relational test providers.
    /// </summary>
    public Guid ConcurrencyStamp { get; set; } = Guid.CreateVersion7();

    public Patient Patient { get; set; } = null!;
    public Doctor? AssignedRadiologist { get; set; }
    public ExamReport? Report { get; set; }
    public ICollection<ExamStatusHistory> StatusHistory { get; set; } = new List<ExamStatusHistory>();
}
