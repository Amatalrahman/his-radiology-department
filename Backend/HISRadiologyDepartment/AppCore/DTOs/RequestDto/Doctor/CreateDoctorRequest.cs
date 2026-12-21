using System.ComponentModel.DataAnnotations;

namespace AppCore.DTOs.RequestDto.Doctor;

public class CreateDoctorRequest
{
    [Required, StringLength(200, MinimumLength = 2)]
    public string FullName { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string Specialty { get; set; } = string.Empty;

    [Required, StringLength(2000)]
    public string Bio { get; set; } = string.Empty;

    [Range(0, 70)]
    public int YearsOfExperience { get; set; }

    [Required, EmailAddress, StringLength(256)]
    public string Email { get; set; } = string.Empty;   // also the sign-in username

    [Required]
    public string Role { get; set; } = string.Empty;
}