using System.Net;
using System.Text;
using System.Text.Json;
using AppCore.Common;
using AppCore.Options;
using Domain.Appointments;
using Infrastructure.Calendar;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Xunit;

namespace HISRadiologyDepartment.Tests;

internal sealed class FakeGoogleCalendarClient : IGoogleCalendarClient
{
    public int Exchanges { get; private set; }
    public int Refreshes { get; private set; }
    public int Upserts { get; private set; }
    public int Deletes { get; private set; }
    public Exception? Failure { get; set; }
    public string? LastEventId { get; private set; }
    public Func<Task>? DuringExport { get; set; }
    public Task<GoogleTokens> ExchangeCodeAsync(string code, string verifier, CancellationToken cancellationToken)
    { Exchanges++; return Task.FromResult(new GoogleTokens("access", "refresh", 3600)); }
    public Task<GoogleTokens> RefreshAsync(string refreshToken, CancellationToken cancellationToken)
    { Refreshes++; if (Failure is not null) throw Failure; return Task.FromResult(new GoogleTokens("refreshed-access", null, 3600)); }
    public async Task<GoogleEventResult> UpsertEventAsync(string accessToken, string calendarId, string eventId, Appointment appointment, CancellationToken cancellationToken)
    {
        Upserts++; LastEventId = eventId;
        if (Failure is not null) throw Failure;
        if (DuringExport is not null) await DuringExport();
        return new(eventId, "https://calendar.google.com/calendar/event?eid=test", Upserts == 1);
    }
    public Task DeleteEventAsync(string accessToken, string calendarId, string eventId, CancellationToken cancellationToken)
    { Deletes++; LastEventId = eventId; if (Failure is not null) throw Failure; return Task.CompletedTask; }
    public Task RevokeAsync(string token, CancellationToken cancellationToken) => Task.CompletedTask;
}

public sealed class GoogleCalendarTests
{
    private sealed class StubHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => handler(request);
    }

    [Fact]
    public async Task EventCreationIsIdempotentAndDoesNotExportClinicalData()
    {
        var methods = new List<HttpMethod>();
        string? inserted = null;
        using var http = new HttpClient(new StubHandler(async request =>
        {
            methods.Add(request.Method);
            Assert.Equal("Bearer", request.Headers.Authorization?.Scheme);
            if (request.Method == HttpMethod.Put && methods.Count == 1) return new(HttpStatusCode.NotFound);
            if (request.Method == HttpMethod.Post)
            {
                inserted = await request.Content!.ReadAsStringAsync();
                return new(HttpStatusCode.Conflict);
            }
            return new(HttpStatusCode.OK) { Content = new StringContent("{\"htmlLink\":\"https://calendar.google.com/event?eid=test\"}", Encoding.UTF8, "application/json") };
        }));
        var client = new GoogleCalendarClient(http, Options.Create(new GoogleCalendarOptions()));
        var appointment = new Appointment
        {
            StartUtc = new(2030, 1, 7, 8, 0, 0, DateTimeKind.Utc), EndUtc = new(2030, 1, 7, 8, 30, 0, DateTimeKind.Utc),
            Reason = "Sensitive reason", Notes = "Sensitive clinical notes"
        };
        var result = await client.UpsertEventAsync("access", "primary", "abcdef012345", appointment, CancellationToken.None);
        Assert.Equal(new[] { HttpMethod.Put, HttpMethod.Post, HttpMethod.Put }, methods);
        Assert.Equal("abcdef012345", result.EventId);
        Assert.DoesNotContain("Sensitive", inserted!);
        using var body = JsonDocument.Parse(inserted!);
        Assert.Equal("private", body.RootElement.GetProperty("visibility").GetString());
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound)]
    [InlineData(HttpStatusCode.Gone)]
    public async Task DeletingAnAlreadyMissingEventSucceeds(HttpStatusCode status)
    {
        using var http = new HttpClient(new StubHandler(_ => Task.FromResult(new HttpResponseMessage(status))));
        await new GoogleCalendarClient(http, Options.Create(new GoogleCalendarOptions()))
            .DeleteEventAsync("access", "primary", "eventid", CancellationToken.None);
    }

    [Fact]
    public async Task RevokedRefreshTokenProducesASanitizedReconnectError()
    {
        using var http = new HttpClient(new StubHandler(_ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.BadRequest)
        { Content = new StringContent("{\"error\":\"invalid_grant\",\"error_description\":\"private provider details\"}", Encoding.UTF8, "application/json") })));
        var error = await Assert.ThrowsAsync<GoogleCalendarException>(() => new GoogleCalendarClient(http, Options.Create(new GoogleCalendarOptions()))
            .RefreshAsync("secret-token", CancellationToken.None));
        Assert.True(error.RequiresReconnection);
        Assert.DoesNotContain("secret", error.Message);
        Assert.DoesNotContain("private", error.Message);
    }

    [Fact]
    public async Task OAuthStateIsBoundToTheDoctorAndCanOnlyBeConsumedOnce()
    {
        using var f = new AppointmentFixture(googleEnabled: true); await f.SeedAsync();
        var provider = new EphemeralDataProtectionProvider();
        var google = new FakeGoogleCalendarClient();
        var options = Options.Create(new GoogleCalendarOptions { Enabled = true, ClientId = "test-client", ClientSecret = "test-secret", RedirectUri = "https://localhost/callback" });
        var service = new GoogleCalendarConnectionService(f.Db, google, provider, f.Queue, options, f.Clock);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.ConnectAsync(AppointmentFixture.PatientCaller));
        var response = await service.ConnectAsync(AppointmentFixture.DoctorCaller);
        var query = QueryHelpers.ParseQuery(new Uri(response.AuthorizationUrl).Query);
        Assert.Equal("offline", query["access_type"].ToString());
        Assert.Equal("S256", query["code_challenge_method"].ToString());
        var state = query["state"].ToString();
        await Assert.ThrowsAsync<ValidationException>(() => service.CompleteAuthorizationAsync("forged", "code", null));
        await service.CompleteAuthorizationAsync(state, "code", null);
        Assert.True((await service.GetStatusAsync(AppointmentFixture.DoctorCaller)).Connected);
        Assert.Equal(f.Doctor.Id, (await f.Db.GoogleCalendarConnections.SingleAsync()).DoctorId);
        Assert.DoesNotContain("refresh", (await f.Db.GoogleCalendarConnections.SingleAsync()).ProtectedRefreshToken);
        await Assert.ThrowsAsync<ValidationException>(() => service.CompleteAuthorizationAsync(state, "code", null));
        Assert.Equal(1, google.Exchanges);
        await service.DisconnectAsync(AppointmentFixture.DoctorCaller);
        Assert.Empty(await f.Db.GoogleCalendarConnections.ToListAsync());
    }

    [Fact]
    public async Task ExpiredOrDeclinedOAuthDoesNotCreateAConnection()
    {
        using var f = new AppointmentFixture(googleEnabled: true); await f.SeedAsync();
        var service = new GoogleCalendarConnectionService(f.Db, new FakeGoogleCalendarClient(), new EphemeralDataProtectionProvider(), f.Queue,
            Options.Create(new GoogleCalendarOptions { Enabled = true, ClientId = "id", ClientSecret = "secret", RedirectUri = "https://localhost/callback" }), f.Clock);
        var response = await service.ConnectAsync(AppointmentFixture.DoctorCaller);
        var state = QueryHelpers.ParseQuery(new Uri(response.AuthorizationUrl).Query)["state"].ToString();
        f.Clock.Now = f.Clock.Now.AddMinutes(11);
        await Assert.ThrowsAsync<ValidationException>(() => service.CompleteAuthorizationAsync(state, "code", null));
        var second = await service.ConnectAsync(AppointmentFixture.DoctorCaller);
        state = QueryHelpers.ParseQuery(new Uri(second.AuthorizationUrl).Query)["state"].ToString();
        await Assert.ThrowsAsync<ValidationException>(() => service.CompleteAuthorizationAsync(state, null, "access_denied"));
        Assert.Empty(await f.Db.GoogleCalendarConnections.ToListAsync());
    }
}
