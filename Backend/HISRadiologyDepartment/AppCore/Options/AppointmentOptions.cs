namespace AppCore.Options;

public sealed class AppointmentOptions
{
    public const string SectionName = "Appointments";
    public int SlotDurationMinutes { get; set; } = 30;
    public string TimeZoneId { get; set; } = "Africa/Cairo";
}

public sealed class GoogleCalendarOptions
{
    public const string SectionName = "GoogleCalendar";
    public bool Enabled { get; set; }
    public string ClientId { get; set; } = string.Empty;
    public string ClientSecret { get; set; } = string.Empty;
    public string RedirectUri { get; set; } = string.Empty;
    public string? DataProtectionKeysPath { get; set; }
    public int PollIntervalSeconds { get; set; } = 10;
    public int MaxAttempts { get; set; } = 5;
}
