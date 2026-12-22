using Domain.Doctors;

namespace Domain.Appointments;

public class GoogleCalendarConnection : BaseEntity
{
    public Guid DoctorId { get; set; }
    public string CalendarId { get; set; } = "primary";
    public string ProtectedAccessToken { get; set; } = string.Empty;
    public string ProtectedRefreshToken { get; set; } = string.Empty;
    public DateTime AccessTokenExpiresAtUtc { get; set; }
    public DateTime ConnectedAtUtc { get; set; }
    public bool RequiresReconnection { get; set; }
    public Doctor Doctor { get; set; } = null!;
}

public class GoogleCalendarAuthorization : BaseEntity
{
    public Guid DoctorId { get; set; }
    public string StateDigest { get; set; } = string.Empty;
    public string ProtectedCodeVerifier { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? ConsumedAtUtc { get; set; }
    public Doctor Doctor { get; set; } = null!;
}
