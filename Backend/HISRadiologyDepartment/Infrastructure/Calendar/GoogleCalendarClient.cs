using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using AppCore.Options;
using Domain.Appointments;
using Microsoft.Extensions.Options;

namespace Infrastructure.Calendar;

public sealed record GoogleTokens(string AccessToken, string? RefreshToken, int ExpiresIn);
public sealed record GoogleEventResult(string EventId, string? EventUrl, bool Created);

public sealed class GoogleCalendarException(string message, bool retryable = false, bool requiresReconnection = false) : Exception(message)
{
    public bool Retryable { get; } = retryable;
    public bool RequiresReconnection { get; } = requiresReconnection;
}

public interface IGoogleCalendarClient
{
    Task<GoogleTokens> ExchangeCodeAsync(string code, string verifier, CancellationToken cancellationToken);
    Task<GoogleTokens> RefreshAsync(string refreshToken, CancellationToken cancellationToken);
    Task<GoogleEventResult> UpsertEventAsync(string accessToken, string calendarId, string eventId, Appointment appointment, CancellationToken cancellationToken);
    Task DeleteEventAsync(string accessToken, string calendarId, string eventId, CancellationToken cancellationToken);
    Task RevokeAsync(string token, CancellationToken cancellationToken);
}

public sealed class GoogleCalendarClient(HttpClient http, IOptions<GoogleCalendarOptions> options) : IGoogleCalendarClient
{
    public const string Scope = "https://www.googleapis.com/auth/calendar.events.owned";

    public Task<GoogleTokens> ExchangeCodeAsync(string code, string verifier, CancellationToken cancellationToken) => TokenAsync(new()
    {
        ["grant_type"] = "authorization_code", ["code"] = code,
        ["redirect_uri"] = options.Value.RedirectUri, ["code_verifier"] = verifier
    }, cancellationToken);

    public Task<GoogleTokens> RefreshAsync(string refreshToken, CancellationToken cancellationToken) => TokenAsync(new()
    { ["grant_type"] = "refresh_token", ["refresh_token"] = refreshToken }, cancellationToken);

    private async Task<GoogleTokens> TokenAsync(Dictionary<string, string> values, CancellationToken cancellationToken)
    {
        values["client_id"] = options.Value.ClientId;
        values["client_secret"] = options.Value.ClientSecret;
        using var response = await http.PostAsync("https://oauth2.googleapis.com/token", new FormUrlEncodedContent(values), cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            if (response.StatusCode == HttpStatusCode.BadRequest)
            {
                using var error = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
                if (error.RootElement.TryGetProperty("error", out var reason) && reason.GetString() == "invalid_grant")
                    throw new GoogleCalendarException("Google authorization expired or was revoked. Reconnect Google Calendar.", requiresReconnection: true);
            }
            ThrowForStatus(response.StatusCode);
        }
        var token = await response.Content.ReadFromJsonAsync<TokenResponse>(cancellationToken);
        if (token is null || string.IsNullOrWhiteSpace(token.AccessToken) || token.ExpiresIn <= 0)
            throw new GoogleCalendarException("Google returned an invalid token response.");
        if (token.Scope is not null && !token.Scope.Split(' ').Contains(Scope))
            throw new GoogleCalendarException("Google Calendar access was not granted. Reconnect and allow calendar access.", requiresReconnection: true);
        return new GoogleTokens(token.AccessToken, token.RefreshToken, token.ExpiresIn);
    }

    public async Task<GoogleEventResult> UpsertEventAsync(string accessToken, string calendarId, string eventId, Appointment appointment, CancellationToken cancellationToken)
    {
        var body = new
        {
            id = eventId,
            summary = "Hospital appointment",
            description = $"Appointment reference: {appointment.Id:N}",
            visibility = "private",
            start = new { dateTime = appointment.StartUtc.ToString("O"), timeZone = "UTC" },
            end = new { dateTime = appointment.EndUtc.ToString("O"), timeZone = "UTC" },
            extendedProperties = new { @private = new { appointmentId = appointment.Id.ToString("N") } }
        };
        // PUT first updates existing exports. Missing events are created with the same stable ID.
        using var update = await SendAsync(HttpMethod.Put, EventUrl(calendarId, eventId), accessToken, body, cancellationToken);
        var created = false;
        HttpResponseMessage? inserted = null;
        try
        {
            var result = update;
            if (update.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone)
            {
                inserted = await SendAsync(HttpMethod.Post, EventsUrl(calendarId), accessToken, body, cancellationToken);
                result = inserted;
                created = true;
                // A previous insert may have succeeded even if its response was lost.
                if (result.StatusCode == HttpStatusCode.Conflict)
                {
                    inserted.Dispose();
                    inserted = await SendAsync(HttpMethod.Put, EventUrl(calendarId, eventId), accessToken, body, cancellationToken);
                    result = inserted;
                    created = false;
                }
            }
            if (!result.IsSuccessStatusCode) ThrowForStatus(result.StatusCode);
            using var json = await JsonDocument.ParseAsync(await result.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
            var link = json.RootElement.TryGetProperty("htmlLink", out var property) ? property.GetString() : null;
            // Only return provider links from the expected HTTPS host.
            if (!Uri.TryCreate(link, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.Host != "www.google.com" && uri.Host != "calendar.google.com") link = null;
            return new GoogleEventResult(eventId, link, created);
        }
        finally { inserted?.Dispose(); }
    }

    public async Task DeleteEventAsync(string accessToken, string calendarId, string eventId, CancellationToken cancellationToken)
    {
        using var result = await SendAsync(HttpMethod.Delete, EventUrl(calendarId, eventId), accessToken, null, cancellationToken);
        if (!result.IsSuccessStatusCode && result.StatusCode is not (HttpStatusCode.NotFound or HttpStatusCode.Gone)) ThrowForStatus(result.StatusCode);
    }

    public async Task RevokeAsync(string token, CancellationToken cancellationToken)
    {
        using var result = await http.PostAsync("https://oauth2.googleapis.com/revoke", new FormUrlEncodedContent(new Dictionary<string, string> { ["token"] = token }), cancellationToken);
        if (!result.IsSuccessStatusCode && result.StatusCode != HttpStatusCode.BadRequest) ThrowForStatus(result.StatusCode);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string token, object? body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null) request.Content = JsonContent.Create(body);
        return await http.SendAsync(request, cancellationToken);
    }

    private static string EventsUrl(string calendarId) => $"https://www.googleapis.com/calendar/v3/calendars/{Uri.EscapeDataString(calendarId)}/events";
    private static string EventUrl(string calendarId, string eventId) => $"{EventsUrl(calendarId)}/{Uri.EscapeDataString(eventId)}";

    private static void ThrowForStatus(HttpStatusCode status) => throw new GoogleCalendarException(
        status switch
        {
            HttpStatusCode.Unauthorized => "Google authorization was rejected. Reconnect Google Calendar.",
            HttpStatusCode.Forbidden => "Google denied calendar access or its quota was exceeded.",
            HttpStatusCode.TooManyRequests => "Google Calendar is temporarily rate limited.",
            _ => $"Google Calendar returned HTTP {(int)status}."
        }, retryable: status is HttpStatusCode.TooManyRequests or HttpStatusCode.Forbidden || (int)status >= 500,
        requiresReconnection: status == HttpStatusCode.Unauthorized);

    private sealed class TokenResponse
    {
        [JsonPropertyName("access_token")] public string? AccessToken { get; set; }
        [JsonPropertyName("refresh_token")] public string? RefreshToken { get; set; }
        [JsonPropertyName("expires_in")] public int ExpiresIn { get; set; }
        [JsonPropertyName("scope")] public string? Scope { get; set; }
    }
}
