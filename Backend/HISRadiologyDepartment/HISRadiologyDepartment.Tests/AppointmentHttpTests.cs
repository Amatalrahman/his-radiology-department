using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using AppCore.Extensions;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Constants;
using HISRadiologyDepartmentAPI.Controllers;
using Infrastructure.Persistence;
using Infrastructure.Repositories;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

namespace HISRadiologyDepartment.Tests;

public sealed class AppointmentHttpTests
{
    private sealed class TestAuthenticationHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var bearer = Request.Headers.Authorization.ToString();
            if (!bearer.StartsWith("Bearer ", StringComparison.Ordinal)) return Task.FromResult(AuthenticateResult.NoResult());
            var user = bearer[7..] switch
            {
                "patient" => (TestUsers.Patient1UserId, Roles.Patient),
                "other-patient" => (TestUsers.Patient2UserId, Roles.Patient),
                "doctor" => (TestUsers.Ref1UserId, Roles.ReferringPhysician),
                "staff" => (TestUsers.StaffId, Roles.Staff),
                _ => (Guid.Empty, string.Empty)
            };
            if (user.Item1 == Guid.Empty) return Task.FromResult(AuthenticateResult.Fail("Invalid test token."));
            var identity = new ClaimsIdentity([new(ClaimTypes.NameIdentifier, user.Item1.ToString()), new(ClaimTypes.Role, user.Item2)], Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }

    [PostgresFact]
    public async Task HttpRoutesEnforceAuthorizationValidateRequestsAndReturnFrontendShape()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var fixture = new AppointmentFixture(database.Options); await fixture.SeedAsync();
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        builder.Services.AddControllers().AddApplicationPart(typeof(AppointmentsController).Assembly)
            .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
        builder.Services.AddScoped(_ => new ApplicationDbContext(database.Options));
        builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
        builder.Services.AddSingleton<IIdentityAccountService>(fixture.Accounts);
        builder.Services.AddApplication();
        builder.Services.AddSingleton<TimeProvider>(fixture.Clock);
        builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, TestAuthenticationHandler>("Test", _ => { });
        builder.Services.AddAuthorization();
        await using var app = builder.Build();
        app.UseAuthentication(); app.UseAuthorization(); app.MapControllers();
        await app.StartAsync();
        try
        {
            using var client = new HttpClient { BaseAddress = new Uri(app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single()) };
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/appointments")).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "patient");
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/appointments", new { })).StatusCode);
            var booking = await client.PostAsJsonAsync("/api/appointments", fixture.Request());
            Assert.Equal(HttpStatusCode.Created, booking.StatusCode);
            Assert.NotNull(booking.Headers.Location);
            var body = await booking.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("Scheduled", body.GetProperty("status").GetString());
            var id = body.GetProperty("id").GetGuid();
            var duplicate = await client.PostAsJsonAsync("/api/appointments", fixture.Request());
            Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
            var status = await client.PostAsJsonAsync($"/api/appointments/{id}/status", new { status = "Confirmed" });
            Assert.Equal(HttpStatusCode.Forbidden, status.StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "doctor");
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/appointments/{id}")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync($"/api/appointments/{id}/cancel", new { reason = "Cancel" })).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "other-patient");
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/appointments/{id}")).StatusCode);
            var list = await client.GetFromJsonAsync<JsonElement>($"/api/appointments?patientId={fixture.Patient.Id}");
            Assert.Equal(0, list.GetProperty("totalCount").GetInt32());
            client.DefaultRequestHeaders.Authorization = new("Bearer", "staff");
            Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync($"/api/appointments/{id}/status", new { status = "Confirmed" })).StatusCode);
        }
        finally { await app.StopAsync(); }
    }
}
