using Domain.Enums;

namespace AppCore.DTOs.ResponseDto.Exam;

public class ExamResponseDto
{
    public Guid Id { get; set; }
    public Guid PatientId { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public Guid? RequestedById { get; set; }
    public string RequestedByName { get; set; } = string.Empty;
    public Guid? AssignedRadiologistId { get; set; }
    public string? AssignedRadiologistName { get; set; }
    public ExamModality Modality { get; set; }
    public string BodyPart { get; set; } = string.Empty;
    public string ClinicalIndication { get; set; } = string.Empty;
    public ExamPriority Priority { get; set; }
    public Guid? SourceAppointmentId { get; set; }
    public SourceAppointmentResponseDto? SourceAppointment { get; set; }
    public ExamStatus Status { get; set; }
    public DateTime RequestedAtUtc { get; set; }
    public DateTime? ScheduledAtUtc { get; set; }
    public ExamReportResponseDto? Report { get; set; }
    public IReadOnlyList<ExamStatusHistoryResponseDto> StatusHistory { get; set; } = [];
}

public class SourceAppointmentResponseDto
{
    public DateTime AppointmentDateUtc { get; set; }
    public string DoctorName { get; set; } = string.Empty;
}

public class ExamReportResponseDto
{
    public string Findings { get; set; } = string.Empty;
    public string Impression { get; set; } = string.Empty;
    public ReportOutcome Outcome { get; set; }
    public FollowUpResponseDto FollowUp { get; set; } = new();
    public string AuthorName { get; set; } = string.Empty;
    public DateTime? FinalizedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}

public class FollowUpResponseDto
{
    public bool Recommended { get; set; }
    public string? Recommendation { get; set; }
    public int? FollowUpInDays { get; set; }
}

public class ExamStatusHistoryResponseDto
{
    public ExamStatus Status { get; set; }
    public DateTime ChangedAtUtc { get; set; }
    public string ChangedByName { get; set; } = string.Empty;
    public string? Note { get; set; }
}
