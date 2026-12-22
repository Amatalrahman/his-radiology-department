using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using AppCore.Interfaces.IRepositories;
using AppCore.Services;
using Domain.Constants;
using HISRadiologyDepartmentAPI.Controllers;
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

public sealed class ContactMessageHttpTests
{
    private sealed class ContactAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var token = Request.Headers.Authorization.ToString();
            if (token is not ("Bearer admin" or "Bearer staff")) return Task.FromResult(AuthenticateResult.NoResult());
            var admin = token == "Bearer admin";
            var identity = new ClaimsIdentity([new(ClaimTypes.NameIdentifier, (admin ? TestUsers.AdminId : TestUsers.StaffId).ToString()),
                new(ClaimTypes.Role, admin ? Roles.Administrator : Roles.Staff)], Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }

    [Fact]
    public async Task PublicSubmissionAndAdministratorInboxMatchFrontendContracts()
    {
        using var fixture = new AppointmentFixture();
        var builder = WebApplication.CreateBuilder(); builder.Logging.ClearProviders(); builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Services.AddControllers().AddApplicationPart(typeof(ContactMessagesController).Assembly)
            .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
        builder.Services.AddSingleton<IContactMessageService>(new ContactMessageService(fixture.UnitOfWork));
        builder.Services.AddAuthentication("ContactTest").AddScheme<AuthenticationSchemeOptions, ContactAuthentication>("ContactTest", _ => { });
        builder.Services.AddAuthorization();
        await using var app = builder.Build(); app.UseAuthentication(); app.UseAuthorization(); app.MapControllers(); await app.StartAsync();
        try
        {
            using var client = new HttpClient { BaseAddress = new Uri(app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single()) };
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/contactmessages")).StatusCode);
            var posted = await client.PostAsJsonAsync("/api/contactmessages", new { fullName = "Patient One", email = "patient@example.com", subject = "Opening hours", message = "What are the opening hours?" });
            Assert.Equal(HttpStatusCode.OK, posted.StatusCode);
            var created = await posted.Content.ReadFromJsonAsync<JsonElement>(); var id = created.GetProperty("id").GetGuid();
            Assert.Equal("Pending", created.GetProperty("status").GetString());
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/contactmessages", new { fullName = "", email = "invalid", subject = "", message = "x" })).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "staff");
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/contactmessages")).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "admin");
            var page = await client.GetFromJsonAsync<JsonElement>("/api/contactmessages/search?subject=Opening&status=Pending&page=1&pageSize=10");
            Assert.Equal(1, page.GetProperty("totalCount").GetInt32());
            var detail = await client.GetFromJsonAsync<JsonElement>($"/api/contactmessages/{id}");
            Assert.Equal("What are the opening hours?", detail.GetProperty("message").GetString());
            Assert.Equal(HttpStatusCode.NoContent, (await client.PatchAsync($"/api/contactmessages/{id}/status?status=Rejected", null)).StatusCode);
            using var response = new StringContent(JsonSerializer.Serialize("Please contact reception."), Encoding.UTF8, "application/json");
            Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync($"/api/contactmessages/{id}/respond", response)).StatusCode);
            detail = await client.GetFromJsonAsync<JsonElement>($"/api/contactmessages/{id}");
            Assert.Equal("Resolved", detail.GetProperty("status").GetString());
            Assert.Equal("Please contact reception.", detail.GetProperty("adminResponse").GetString());
        }
        finally { await app.StopAsync(); }
    }
}
