using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace AppCore.DTOs.RequestDto.Auth;

public class RegisterRequest
{
    [Required, StringLength(200, MinimumLength = 2)]
    public string FullName { get; set; } = string.Empty;

    [Required, EmailAddress, StringLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;

    [Required]
    public DateOnly? DateOfBirth { get; set; }

    [Required, EnumDataType(typeof(Gender))]
    public Gender? Gender { get; set; }

    [Required, Phone, StringLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;
}