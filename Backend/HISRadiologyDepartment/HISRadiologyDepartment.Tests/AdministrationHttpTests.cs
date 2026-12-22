using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using AppCore.DTOs.RequestDto.User;
using AppCore.Extensions;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Services;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Domain.Exams;
using Domain.Identity;
using Domain.Patients;
using HISRadiologyDepartmentAPI.Controllers;
using Infrastructure.Identity;
using Infrastructure.Persistence;
using Infrastructure.Repositories;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;
using Xunit;

namespace HISRadiologyDepartment.Tests;

/// Dashboard counters and user administration over real HTTP routes, with in-memory databases.
public sealed class AdministrationHttpTests
{
    /// "Bearer {userId}:{role}"
    private sealed class HeaderAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var header = Request.Headers.Authorization.ToString();
            if (!header.StartsWith("Bearer ", StringComparison.Ordinal)) return Task.FromResult(AuthenticateResult.NoResult());
            var parts = header[7..].Split(':');
            var identity = new ClaimsIdentity([new(ClaimTypes.NameIdentifier, parts[0]), new(ClaimTypes.Role, parts[1])], Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }

    private sealed class NoPhotoStorage : IPatientPhotoStorage
    {
        public Task<string> SaveAsync(Stream content, long length) => throw new NotSupportedException();
        public (Stream Content, string ContentType)? OpenRead(string storageKey) => null;
    }

    private sealed class Api : IAsyncDisposable
    {
        private readonly WebApplication _app;
        private readonly IServiceScope _scope;
        public HttpClient Client { get; }
        public Guid AdminId { get; private set; }
        public IServiceProvider Services => _scope.ServiceProvider;
        public ApplicationDbContext Db => Services.GetRequiredService<ApplicationDbContext>();

        private Api(WebApplication app)
        {
            _app = app;
            _scope = app.Services.CreateScope();
            Client = new HttpClient { BaseAddress = new Uri(app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single()) };
        }

        public static async Task<Api> StartAsync()
        {
            var name = Guid.NewGuid().ToString("N");
            var builder = WebApplication.CreateBuilder();
            builder.Logging.ClearProviders(); builder.WebHost.UseUrls("http://127.0.0.1:0");
            builder.Services.AddControllers().AddApplicationPart(typeof(UsersController).Assembly)
                .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
            AddData(builder.Services, o => o.UseInMemoryDatabase($"app-{name}"), o => o.UseInMemoryDatabase($"identity-{name}"));
            builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, HeaderAuthentication>("Test", _ => { });
            builder.Services.AddAuthorization();
            var app = builder.Build(); app.UseAuthentication(); app.UseAuthorization(); app.MapControllers();
            await app.StartAsync();

            var api = new Api(app);
            var roles = api.Services.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
            foreach (var role in Roles.All) await roles.CreateAsync(new IdentityRole<Guid>(role) { Id = Guid.NewGuid() });
            var admin = await api.Services.GetRequiredService<IIdentityAccountService>().CreateAsync("admin@his.local", "Admin User", Roles.Administrator);
            api.AdminId = admin.UserId!.Value;
            api.SignIn(api.AdminId, Roles.Administrator);
            return api;
        }

        public void SignIn(Guid id, string role) => Client.DefaultRequestHeaders.Authorization = new("Bearer", $"{id}:{role}");
        public Task<JsonElement> GetAsync(string url) => Client.GetFromJsonAsync<JsonElement>(url);

        public async ValueTask DisposeAsync()
        {
            Client.Dispose(); _scope.Dispose();
            await _app.DisposeAsync();
        }
    }

    private static void AddData(IServiceCollection services, Action<DbContextOptionsBuilder> app, Action<DbContextOptionsBuilder> identity)
    {
        services.AddDbContext<ApplicationDbContext>(app);
        services.AddDbContext<ApplicationIdentityDbContext>(identity);
        services.AddIdentityCore<ApplicationUser>(o => { o.User.RequireUniqueEmail = true; o.Password.RequiredLength = 8; })
            .AddRoles<IdentityRole<Guid>>().AddEntityFrameworkStores<ApplicationIdentityDbContext>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IIdentityAccountService, IdentityAccountService>();
        services.AddScoped<IUserAdministrationService, UserAdministrationService>();
        services.AddSingleton<IPatientPhotoStorage, NoPhotoStorage>();
        services.AddApplication();
    }

    private static Dictionary<string, int> Counts(JsonElement rows, string key = "key") =>
        rows.EnumerateArray().ToDictionary(r => r.GetProperty(key).GetString()!, r => r.GetProperty("count").GetInt32());

    [Fact]
    public async Task CountersReturnNumbersGroupedByClinicDayStatusAndModality()
    {
        await using var api = await Api.StartAsync();
        var patient = new Patient { FullName = "Patient One", PhoneNumber = "01001234567" };
        var doctor = new Doctor { FullName = "Doctor One", Specialty = "Internal Medicine" };
        api.Db.AddRange(patient, doctor);
        void Visit(string start, AppointmentStatus status) => api.Db.Add(new Appointment
        { PatientId = patient.Id, DoctorId = doctor.Id, StartUtc = DateTime.Parse(start).ToUniversalTime(), EndUtc = DateTime.Parse(start).ToUniversalTime().AddMinutes(30), Status = status });
        Visit("2026-12-01T21:59:00Z", AppointmentStatus.Completed);   // 1 Dec 23:59 in Cairo
        Visit("2026-12-01T22:00:00Z", AppointmentStatus.Completed);   // 2 Dec 00:00 in Cairo
        Visit("2026-12-02T10:00:00Z", AppointmentStatus.Completed);
        Visit("2026-12-02T22:00:00Z", AppointmentStatus.Completed);   // 3 Dec in Cairo, outside the range below
        Visit("2026-12-02T11:00:00Z", AppointmentStatus.Cancelled);
        void Exam(string requested, ExamStatus status, ExamModality modality) => api.Db.Add(new RadiologyExam
        { PatientId = patient.Id, RequestedById = api.AdminId, RequestedAtUtc = DateTime.Parse(requested).ToUniversalTime(), Status = status, Modality = modality });
        Exam("2026-11-01T10:00:00Z", ExamStatus.InProgress, ExamModality.CT);
        Exam("2026-12-01T10:00:00Z", ExamStatus.InProgress, ExamModality.MRI);
        Exam("2026-12-02T10:00:00Z", ExamStatus.Pending, ExamModality.MRI);
        await api.Db.SaveChangesAsync();

        Assert.Equal(1, (await api.GetAsync("/api/patients/count")).GetInt32());
        Assert.Equal(1, (await api.GetAsync("/api/doctors/count")).GetInt32());
        Assert.Equal(2, (await api.GetAsync("/api/exams/count")).GetInt32());
        Assert.Equal(4, (await api.GetAsync("/api/appointments/count?status=Completed")).GetInt32());

        var days = Counts(await api.GetAsync("/api/appointments/count/date?status=Completed&from=2026-12-01&to=2026-12-02"), "date");
        Assert.Equal(new Dictionary<string, int> { ["2026-12-01"] = 1, ["2026-12-02"] = 2 }, days);

        Assert.Equal(new Dictionary<string, int> { ["Completed"] = 4, ["Cancelled"] = 1 }, Counts(await api.GetAsync("/api/appointments/count/status")));
        Assert.Equal(new Dictionary<string, int> { ["Completed"] = 2, ["Cancelled"] = 1 },
            Counts(await api.GetAsync("/api/appointments/count/status?from=2026-12-01T22:00:00.000Z&to=2026-12-02T22:00:00.000Z")));
        Assert.Equal(new Dictionary<string, int> { ["InProgress"] = 1, ["Pending"] = 1 }, Counts(await api.GetAsync("/api/exams/count/status?from=2026-12-01T00:00:00.000Z")));
        Assert.Equal(new Dictionary<string, int> { ["CT"] = 1, ["MRI"] = 2 }, Counts(await api.GetAsync("/api/exams/count/modality")));

        Assert.Equal(HttpStatusCode.BadRequest, (await api.Client.GetAsync("/api/appointments/count")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await api.Client.GetAsync("/api/appointments/count/date?status=Completed&from=2026-12-02&to=2026-12-01")).StatusCode);
        api.SignIn(TestUsers.StaffId, Roles.Staff);
        foreach (var url in new[] { "appointments/count?status=Completed", "appointments/count/status", "exams/count/status", "exams/count/modality", "patients/count", "doctors/count" })
            Assert.Equal(HttpStatusCode.Forbidden, (await api.Client.GetAsync($"/api/{url}")).StatusCode);
    }

    [Fact]
    public async Task EveryModalityHasAnEstimatedPriceForThoseWhoRequestExams()
    {
        await using var api = await Api.StartAsync();
        foreach (var role in new[] { Roles.Administrator, Roles.Staff, Roles.ReferringPhysician })
        {
            api.SignIn(Guid.NewGuid(), role);
            var prices = (await api.GetAsync("/api/exams/prices")).EnumerateArray().ToList();
            Assert.Equal(Enum.GetNames<ExamModality>().Order(), prices.Select(p => p.GetProperty("modality").GetString()!).Order());
            Assert.All(prices, p => Assert.True(p.GetProperty("estimatedPrice").GetDecimal() > 0));
            Assert.All(prices, p => Assert.Equal(ExamPrices.Currency, p.GetProperty("currency").GetString()));
            Assert.Equal(ExamPrices.Ct, prices.Single(p => p.GetProperty("modality").GetString() == "CT").GetProperty("estimatedPrice").GetDecimal());
        }
        api.SignIn(Guid.NewGuid(), Roles.Patient);
        Assert.Equal(HttpStatusCode.Forbidden, (await api.Client.GetAsync("/api/exams/prices")).StatusCode);
    }

    [Fact]
    public async Task DayCountsHandleTheCairoClockChangeThatSkipsMidnight()
    {
        var time = new AppointmentTime(new AppCore.Options.AppointmentOptions());
        Assert.Equal(new DateTime(2026, 4, 23, 22, 0, 0, DateTimeKind.Utc), time.DayStartUtc(new DateOnly(2026, 4, 24)));
        Assert.Equal(new DateOnly(2026, 4, 24), time.LocalDate(time.DayStartUtc(new DateOnly(2026, 4, 24))));
        await Task.CompletedTask;
    }

    [Fact]
    public async Task AdministratorCreatesStaffWhoCanSignInAndIsListed()
    {
        await using var api = await Api.StartAsync();
        var response = await api.Client.PostAsJsonAsync("/api/users", new { fullName = "Mona Adel", email = "mona@his.local", role = "Staff", patientId = (Guid?)null, doctorId = (Guid?)null });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<JsonElement>();
        var id = created.GetProperty("user").GetProperty("id").GetGuid();
        Assert.Equal("Staff", created.GetProperty("user").GetProperty("role").GetString());

        async Task<bool> CanSignIn(string? password)
        {
            using var scope = api.Services.GetRequiredService<IServiceScopeFactory>().CreateScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            return await users.CheckPasswordAsync((await users.FindByNameAsync("mona@his.local"))!, password!);
        }
        var first = created.GetProperty("temporaryPassword").GetString();
        Assert.True(await CanSignIn(first));

        var list = await api.GetAsync("/api/users?page=1&pageSize=10&search=MONA&role=Staff&active=true");
        Assert.Equal(1, list.GetProperty("totalCount").GetInt32());
        Assert.Equal(id, list.GetProperty("items")[0].GetProperty("id").GetGuid());
        Assert.Equal(0, (await api.GetAsync("/api/users?role=Patient")).GetProperty("totalCount").GetInt32());
        Assert.Empty(await api.Db.Doctors.ToListAsync());   // staff never appear in the public doctor directory

        var duplicate = await api.Client.PostAsJsonAsync("/api/users", new { fullName = "Other", email = "mona@his.local", role = "Staff" });
        Assert.Equal(HttpStatusCode.BadRequest, duplicate.StatusCode);
        Assert.True((await duplicate.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors").TryGetProperty("email", out _));

        var reset = await api.Client.PostAsync($"/api/users/{id}/reset-password", null);
        var second = (await reset.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("temporaryPassword").GetString();
        Assert.False(await CanSignIn(first));
        Assert.True(await CanSignIn(second));

        api.SignIn(id, Roles.Staff);
        Assert.Equal(HttpStatusCode.Forbidden, (await api.Client.GetAsync("/api/users")).StatusCode);
        api.Client.DefaultRequestHeaders.Authorization = null;
        Assert.Equal(HttpStatusCode.Unauthorized, (await api.Client.GetAsync("/api/users")).StatusCode);
    }

    [Fact]
    public async Task UpdatesProtectAdministratorsAndKeepProfileLinksUnique()
    {
        await using var api = await Api.StartAsync();
        var doctor = new Doctor { FullName = "Dr. Reem", Specialty = "Internal Medicine" };
        api.Db.Add(doctor); await api.Db.SaveChangesAsync();

        Task<HttpResponseMessage> Put(Guid id, string role, bool isActive = true, Guid? doctorId = null, Guid? patientId = null) =>
            api.Client.PutAsJsonAsync($"/api/users/{id}", new { fullName = "Renamed User", role, isActive, patientId, doctorId });
        async Task<Guid> Create(string email, string role, Guid? doctorId = null)
        {
            var response = await api.Client.PostAsJsonAsync("/api/users", new { fullName = "New User", email, role, doctorId });
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("user").GetProperty("id").GetGuid();
        }

        Assert.Equal(HttpStatusCode.Conflict, (await Put(api.AdminId, Roles.Staff)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Put(api.AdminId, Roles.Administrator, isActive: false)).StatusCode);
        api.SignIn(Guid.NewGuid(), Roles.Administrator);   // someone else, but it is still the last administrator
        Assert.Equal(HttpStatusCode.Conflict, (await Put(api.AdminId, Roles.Staff)).StatusCode);

        var reem = await Create("reem@his.local", Roles.ReferringPhysician, doctor.Id);
        Assert.Equal(doctor.Id, (await api.GetAsync($"/api/users/{reem}")).GetProperty("doctorId").GetGuid());
        var karim = await Create("karim@his.local", Roles.Staff);
        Assert.Equal(HttpStatusCode.BadRequest, (await Put(karim, Roles.Radiologist, doctorId: doctor.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Put(karim, Roles.Staff, patientId: Guid.NewGuid())).StatusCode);
        Assert.Equal("Staff", (await api.GetAsync($"/api/users/{karim}")).GetProperty("role").GetString());

        var updated = await (await Put(karim, Roles.Radiologist, isActive: false)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Radiologist", updated.GetProperty("role").GetString());
        Assert.False(updated.GetProperty("isActive").GetBoolean());
        Assert.Equal("Renamed User", updated.GetProperty("fullName").GetString());

        Assert.Equal(JsonValueKind.Null, (await (await Put(reem, Roles.ReferringPhysician)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("doctorId").ValueKind);
        Assert.Equal(HttpStatusCode.OK, (await Put(karim, Roles.Radiologist, doctorId: doctor.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Put(Guid.NewGuid(), Roles.Staff)).StatusCode);
    }

    /// The in-memory provider accepts queries PostgreSQL cannot run. Nothing listens on this port, so reaching
    /// the connection proves the query was translated to SQL; an untranslatable one fails before that.
    [Fact]
    public async Task QueriesTranslateToPostgreSql()
    {
        const string connection = "Host=127.0.0.1;Port=1;Database=none;Username=none;Timeout=2";
        var services = new ServiceCollection();
        services.AddLogging();
        AddData(services, o => o.UseNpgsql(connection), o => o.UseNpgsql(connection));
        await using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        var appointments = scope.ServiceProvider.GetRequiredService<IAppointmentService>();
        var exams = scope.ServiceProvider.GetRequiredService<IRadiologyExamService>();
        var users = scope.ServiceProvider.GetRequiredService<IUserAdministrationService>();
        var from = DateTimeOffset.UtcNow.AddDays(-1); var to = DateTimeOffset.UtcNow;

        foreach (var query in new Func<Task>[]
        {
            () => appointments.CountAsync(AppointmentStatus.Completed, new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 2)),
            () => appointments.CountByStatusAsync(from, to),
            () => exams.CountByStatusAsync(from, to),
            () => exams.CountByModalityAsync(from, to),
            () => users.GetPagedAsync(new UserSearchRequest { Search = "a", Role = Roles.Staff, Active = true })
        })
        {
            var error = await Assert.ThrowsAnyAsync<Exception>(query);
            Assert.True(error is NpgsqlException || error.InnerException is NpgsqlException, error.ToString());
        }
    }
}
