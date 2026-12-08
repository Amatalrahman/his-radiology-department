using Domain.Enums;
using System.ComponentModel.DataAnnotations;

namespace AppCore.DTOs.RequestDto.Patient;

public class UpdatePatientDto
{
    [StringLength(200, MinimumLength = 2)]
    public string? FullName { get; set; }

    public DateOnly? DateOfBirth { get; set; }

    [EnumDataType(typeof(Gender))]
    public Gender? Gender { get; set; }

    [EmailAddress]
    [StringLength(256)]
    public string? Email { get; set; }

    [Phone]
    [StringLength(20)]
    public string? PhoneNumber { get; set; }

    [StringLength(500)]
    public string? Address { get; set; }
}
