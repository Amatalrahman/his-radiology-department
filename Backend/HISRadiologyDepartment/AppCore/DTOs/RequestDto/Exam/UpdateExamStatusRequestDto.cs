using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace AppCore.DTOs.RequestDto.Exam;

public class UpdateExamStatusRequestDto
{
    [Required]
    public ExamStatus? Status { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }
}
