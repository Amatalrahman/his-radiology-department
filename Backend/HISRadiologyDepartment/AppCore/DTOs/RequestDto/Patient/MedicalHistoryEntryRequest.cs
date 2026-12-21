using System.ComponentModel.DataAnnotations;

namespace AppCore.DTOs.RequestDto.Patient;

public class MedicalHistoryEntryRequest
{
    [Required]
    public DateOnly? EntryDate { get; set; }

    [Required, StringLength(200, MinimumLength = 2)]
    public string Title { get; set; } = string.Empty;

    [StringLength(2000)]
    public string? Notes { get; set; }
}