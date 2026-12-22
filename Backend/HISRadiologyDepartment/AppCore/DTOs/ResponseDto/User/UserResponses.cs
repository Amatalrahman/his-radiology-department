namespace AppCore.DTOs.ResponseDto.User;

public class UserAccountResponse
{
    public Guid Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public Guid? PatientId { get; set; }
    public Guid? DoctorId { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

/// The temporary password is returned only here and is never stored in plain text.
public sealed record UserCreatedResponse(UserAccountResponse User, string? TemporaryPassword);

public sealed record PasswordResetResponse(string TemporaryPassword);
