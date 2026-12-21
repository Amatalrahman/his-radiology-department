using Domain.Enums;

namespace Domain.Exams;

public class ExamReport : BaseEntity
{
    public Guid ExamId { get; set; }

    public string Findings { get; set; } = string.Empty;
    public string Impression { get; set; } = string.Empty;
    public ReportOutcome Outcome { get; set; }

    public bool FollowUpRecommended { get; set; }
    public string? FollowUpRecommendation { get; set; }
    public int? FollowUpInDays { get; set; }

    /// <summary>
    /// Identity user ID (stored in ApplicationIdentityDbContext; no cross-DB foreign key).
    /// </summary>
    public Guid AuthorId { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? FinalizedAtUtc { get; set; }

    public RadiologyExam Exam { get; set; } = null!;
}
