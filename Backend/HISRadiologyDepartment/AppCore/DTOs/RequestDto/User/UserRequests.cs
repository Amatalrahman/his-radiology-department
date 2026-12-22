using System.ComponentModel.DataAnnotations;

namespace AppCore.DTOs.RequestDto.User;

public class UserSearchRequest : PagedRequest
{
    /// Matches full name or email, ignoring case.
    public string? Search { get; set; }
    public string? Role { get; set; }
    public bool? Active { get; set; }
}

public class CreateUserRequest
{
    [Required, StringLength(200, MinimumLength = 2)]
    public string FullName { get; set; } = string.Empty;

    [Required, EmailAddress, StringLength(256)]
    public string Email { get; set; } = string.Empty;   // also the sign-in username

    [Required]
    public string Role { get; set; } = string.Empty;

    public Guid? PatientId { get; set; }
    public Guid? DoctorId { get; set; }
}

/// PUT replaces everything: a null PatientId or DoctorId removes that link.
public class UpdateUserRequest
{
    [Required, StringLength(200, MinimumLength = 2)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    public string Role { get; set; } = string.Empty;

    [Required]
    public bool? IsActive { get; set; }

    public Guid? PatientId { get; set; }
    public Guid? DoctorId { get; set; }
}
