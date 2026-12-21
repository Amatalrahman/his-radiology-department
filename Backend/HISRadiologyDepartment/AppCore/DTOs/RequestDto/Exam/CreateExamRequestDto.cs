using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace AppCore.DTOs.RequestDto.Exam;

public class CreateExamRequestDto
{
    [Required]
    public Guid? PatientId { get; set; }

    [Required]
    public ExamModality? Modality { get; set; }

    [Required]
    [MaxLength(100)]
    public string BodyPart { get; set; } = string.Empty;

    [Required]
    [MaxLength(1000)]
    public string ClinicalIndication { get; set; } = string.Empty;

    [Required]
    public ExamPriority? Priority { get; set; }

    public Guid? SourceAppointmentId { get; set; }

    public Guid? AssignedRadiologistId { get; set; }

    public DateTime? ScheduledAtUtc { get; set; }
}
