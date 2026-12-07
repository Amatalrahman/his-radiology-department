using System.ComponentModel.DataAnnotations;
using Domain.Enums;
using Microsoft.AspNetCore.Http;

namespace AppCore.DTOs.RequestDto.Patient;

/// <summary>Patient details and an optional photo submitted during registration.</summary>
public sealed record CreatePatientRequestDto
{
    [Required]
    [StringLength(200, MinimumLength = 2)]
    public required string FullName { get; init; }

    [Required]
    public DateOnly? DateOfBirth { get; init; }

    [Required]
    [EnumDataType(typeof(Gender))]
    public Gender? Gender { get; init; }

    [Required]
    [Phone]
    [StringLength(20)]
    public required string PhoneNumber { get; init; }

    [EmailAddress]
    [StringLength(256)]
    public string? Email { get; init; }

    [StringLength(500)]
    public string? Address { get; init; }

    public IFormFile? Photo { get; init; }
}
