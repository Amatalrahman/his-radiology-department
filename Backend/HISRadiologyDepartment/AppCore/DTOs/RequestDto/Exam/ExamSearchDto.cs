using Domain.Enums;

namespace AppCore.DTOs.RequestDto.Exam;

public class ExamSearchDto : PagedRequest
{
    public Guid? PatientId { get; set; }
    public ExamStatus? Status { get; set; }
    public ExamModality? Modality { get; set; }
    public ExamPriority? Priority { get; set; }
    public Guid? AssignedRadiologistId { get; set; }
    public string? Search { get; set; }
    public string? Sort { get; set; }
}
