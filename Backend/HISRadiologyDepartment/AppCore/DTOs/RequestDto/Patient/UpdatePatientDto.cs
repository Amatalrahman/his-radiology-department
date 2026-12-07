using Domain.Enums;
using System.ComponentModel.DataAnnotations;

public class UpdatePatientDto
{
    [StringLength(150)]
    public string? FullName { get; set; }

    public DateOnly? DateOfBirth { get; set; }

    [EnumDataType(typeof(Gender))]
    public Gender? Gender { get; set; }

    [EmailAddress]
    [StringLength(255)]
    public string? Email { get; set; }

    [Phone]
    [StringLength(20)]
    public string? PhoneNumber { get; set; }

    [StringLength(500)]
    public string? Address { get; set; }

    public string? PhotoStorageKey { get; set; }
}