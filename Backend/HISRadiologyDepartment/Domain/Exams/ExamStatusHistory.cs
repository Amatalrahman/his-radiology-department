using Domain.Enums;

namespace Domain.Exams;

public class ExamStatusHistory : BaseEntity
{
    public Guid ExamId { get; set; }
    public ExamStatus Status { get; set; }
    public DateTime ChangedAtUtc { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Identity user ID (stored in ApplicationIdentityDbContext; no cross-DB foreign key).
    /// </summary>
    public Guid ChangedByUserId { get; set; }
    public string? Note { get; set; }

    public RadiologyExam Exam { get; set; } = null!;
}
