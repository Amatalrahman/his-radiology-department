using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace AppCore.DTOs.RequestDto.Exam;

public class FollowUpInputDto
{
    public bool Recommended { get; set; }

    [MaxLength(500)]
    public string? Recommendation { get; set; }

    public int? FollowUpInDays { get; set; }
}

public class SaveExamReportRequestDto
{
    [MaxLength(8000)]
    public string Findings { get; set; } = string.Empty;

    [MaxLength(4000)]
    public string Impression { get; set; } = string.Empty;

    public ReportOutcome? Outcome { get; set; }

    public FollowUpInputDto? FollowUp { get; set; }
}
