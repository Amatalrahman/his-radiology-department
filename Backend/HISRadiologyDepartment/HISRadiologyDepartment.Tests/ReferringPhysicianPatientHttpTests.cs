using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Encodings.Web;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Services;
using Domain.Constants;
using Domain.Exams;
using Domain.Patients;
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

public sealed class ReferringPhysicianPatientHttpTests
{
    private sealed class PatientAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var (id, role) = Request.Headers.Authorization.ToString() switch
            {
                "Bearer referring" => (TestUsers.Ref1UserId, Roles.ReferringPhysician),
                "Bearer other" => (TestUsers.Ref2UserId, Roles.ReferringPhysician),
                "Bearer staff" => (TestUsers.StaffId, Roles.Staff),
                "Bearer admin" => (TestUsers.AdminId, Roles.Administrator),
                _ => (Guid.Empty, string.Empty)
            };
            if (id == Guid.Empty) return Task.FromResult(AuthenticateResult.NoResult());
            var identity = new ClaimsIdentity([new(ClaimTypes.NameIdentifier, id.ToString()), new(ClaimTypes.Role, role)], Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }

    private sealed class UnusedPhotoStorage : IPatientPhotoStorage
    {
        public Task<string> SaveAsync(Stream content, long length) => throw new NotSupportedException();
        public (Stream Content, string ContentType)? OpenRead(string storageKey) => null;
    }

    [Fact]
    public async Task ReferringPhysicianCanLookUpLinkedPatientsWithoutGainingListOrWriteAccess()
    {
        using var fixture = new AppointmentFixture();
        await fixture.SeedAsync();
        await fixture.Service.CreateAsync(fixture.Request(), AppointmentFixture.Admin);
        fixture.Db.RadiologyExams.Add(new RadiologyExam { PatientId = fixture.OtherPatient.Id, RequestedById = TestUsers.Ref1UserId });
        var unrelated = new Patient { FullName = "Unrelated patient", PhoneNumber = "01012345678" };
        fixture.Db.Patients.Add(unrelated);
        await fixture.Db.SaveChangesAsync();

        var builder = WebApplication.CreateBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Services.AddControllers().AddApplicationPart(typeof(PatientsController).Assembly);
        builder.Services.AddSingleton<IUnitOfWork>(fixture.UnitOfWork);
        builder.Services.AddSingleton<IPatientService>(new PatientService(fixture.UnitOfWork, new UnusedPhotoStorage()));
        builder.Services.AddAuthentication("PatientTest").AddScheme<AuthenticationSchemeOptions, PatientAuthentication>("PatientTest", _ => { });
        builder.Services.AddAuthorization();
        await using var app = builder.Build();
        app.UseAuthentication(); app.UseAuthorization(); app.MapControllers();
        await app.StartAsync();
        try
        {
            using var client = new HttpClient { BaseAddress = new Uri(app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single()) };
            var appointmentPatientUrl = $"/api/patients/{fixture.Patient.Id}";
            var examPatientUrl = $"/api/patients/{fixture.OtherPatient.Id}";
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(appointmentPatientUrl)).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "referring");
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(appointmentPatientUrl)).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(examPatientUrl)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/patients/{unrelated.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/patients")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/patients/search?search=Patient")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.PatchAsJsonAsync(appointmentPatientUrl, new { fullName = "Changed" })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync(appointmentPatientUrl)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsync("/api/patients", new MultipartFormDataContent())).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(appointmentPatientUrl + "/photo")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsync(appointmentPatientUrl + "/photo", new MultipartFormDataContent())).StatusCode);
            client.DefaultRequestHeaders.Authorization = new("Bearer", "other");
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(appointmentPatientUrl)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(examPatientUrl)).StatusCode);
            foreach (var role in new[] { "staff", "admin" })
            {
                client.DefaultRequestHeaders.Authorization = new("Bearer", role);
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/patients/{unrelated.Id}")).StatusCode);
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/patients")).StatusCode);
            }
        }
        finally { await app.StopAsync(); }
    }
}
