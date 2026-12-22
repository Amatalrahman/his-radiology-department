using System.Text.Json;
using System.Text.Json.Serialization;
using AppCore.Common;
using AppCore.DTOs.RequestDto.Appointment;
using AppCore.Interfaces.IServices;
using AppCore.Options;
using AppCore.Services;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Domain.Patients;
using Infrastructure.Persistence;
using Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Xunit;

namespace HISRadiologyDepartment.Tests;

internal sealed class AppointmentTestClock : TimeProvider
{
    public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse("2030-01-01T00:00:00Z");
    public override DateTimeOffset GetUtcNow() => Now;
}

internal sealed class AppointmentFixture : IDisposable
{
    public ApplicationDbContext Db { get; }
    public UnitOfWork UnitOfWork { get; }
    public FakeIdentityAccountService Accounts { get; } = TestUsers.BuildAccounts();
    public AppointmentTestClock Clock { get; } = new();
    public IOptions<AppointmentOptions> Options { get; } = Microsoft.Extensions.Options.Options.Create(new AppointmentOptions());
    public IOptions<GoogleCalendarOptions> GoogleOptions { get; }
    public AppointmentAccess Access { get; }
    public AppointmentCalendarQueue Queue { get; }
    public DoctorAvailabilityService Availability { get; }
    public AppointmentService Service { get; }
    public Patient Patient { get; } = new() { FullName = "Patient One", ApplicationUserId = TestUsers.Patient1UserId, PhoneNumber = "01001234567" };
    public Patient OtherPatient { get; } = new() { FullName = "Patient Two", ApplicationUserId = TestUsers.Patient2UserId, PhoneNumber = "01001234568" };
    public Doctor Doctor { get; } = new() { FullName = "Doctor One", Specialty = "Internal Medicine", ApplicationUserId = TestUsers.Ref1UserId };
    public Doctor OtherDoctor { get; } = new() { FullName = "Doctor Two", Specialty = "Internal Medicine", ApplicationUserId = TestUsers.Ref2UserId };
    public static AppointmentCallerContext Admin => new(TestUsers.AdminId, Roles.Administrator, "Admin User");
    public static AppointmentCallerContext PatientCaller => new(TestUsers.Patient1UserId, Roles.Patient, "Patient One");
    public static AppointmentCallerContext DoctorCaller => new(TestUsers.Ref1UserId, Roles.ReferringPhysician, "Doctor One");

    public AppointmentFixture(DbContextOptions<ApplicationDbContext>? dbOptions = null, bool googleEnabled = false)
    {
        Db = new ApplicationDbContext(dbOptions ?? new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        GoogleOptions = Microsoft.Extensions.Options.Options.Create(new GoogleCalendarOptions { Enabled = googleEnabled });
        UnitOfWork = new UnitOfWork(Db);
        Access = new AppointmentAccess(UnitOfWork);
        Queue = new AppointmentCalendarQueue(UnitOfWork, GoogleOptions, Clock);
        Availability = new DoctorAvailabilityService(UnitOfWork, Accounts, Access, Options, Clock);
        Service = new AppointmentService(UnitOfWork, Accounts, Access, Availability, Queue, Options, Clock);
    }

    public async Task SeedAsync()
    {
        Db.Patients.AddRange(Patient, OtherPatient);
        Db.Doctors.AddRange(Doctor, OtherDoctor);
        foreach (var doctor in new[] { Doctor, OtherDoctor })
            foreach (var day in Enum.GetValues<DayOfWeek>())
                Db.DoctorWorkingHours.Add(new DoctorWorkingHours { DoctorId = doctor.Id, DayOfWeek = day, StartLocal = new(9, 0), EndLocal = new(17, 0) });
        await Db.SaveChangesAsync();
    }

    public CreateAppointmentRequest Request(DateTimeOffset? start = null, Guid? patientId = null, Guid? doctorId = null) => new()
    {
        PatientId = patientId ?? Patient.Id, DoctorId = doctorId ?? Doctor.Id,
        StartUtc = start ?? DateTimeOffset.Parse("2030-01-07T08:00:00Z"), DurationMinutes = 30,
        Reason = "Follow-up", Notes = "Private clinical notes"
    };

    public void Dispose() => Db.Dispose();
}

public sealed class AppointmentTests
{
    [Fact]
    public async Task BookingSavesHistoryAndOutboxAndMatchesFrontendJson()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var created = await f.Service.CreateAsync(f.Request(), AppointmentFixture.PatientCaller);
        Assert.Equal(AppointmentStatus.Scheduled, created.Status);
        Assert.Equal(TimeSpan.FromMinutes(30), created.EndUtc - created.StartUtc);
        Assert.Single(await f.Db.AppointmentHistory.ToListAsync());
        Assert.Single(await f.Db.CalendarOutbox.ToListAsync());
        Assert.Equal(CalendarSyncStatus.NotSynced, created.CalendarSync.Status);
        var json = JsonSerializer.Serialize(created, new JsonSerializerOptions(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } });
        using var doc = JsonDocument.Parse(json);
        Assert.Equal("Scheduled", doc.RootElement.GetProperty("status").GetString());
        Assert.Equal("GoogleCalendar", doc.RootElement.GetProperty("calendarSync").GetProperty("provider").GetString());
        Assert.Equal("Omar Hassan", created.StatusHistory.Single().ChangedByName);
    }

    [Fact]
    public async Task RejectsDoctorAndPatientOverlapsButAllowsAdjacentBookings()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var request = f.Request();
        await f.Service.CreateAsync(request, AppointmentFixture.Admin);
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.CreateAsync(f.Request(patientId: f.OtherPatient.Id), AppointmentFixture.Admin));
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.CreateAsync(f.Request(doctorId: f.OtherDoctor.Id), AppointmentFixture.Admin));
        await f.Service.CreateAsync(f.Request(request.StartUtc!.Value.AddMinutes(30)), AppointmentFixture.Admin);
        Assert.Equal(2, await f.Db.Appointments.CountAsync());
        Assert.Equal(2, await f.Db.AppointmentHistory.CountAsync());
        Assert.Equal(2, await f.Db.CalendarOutbox.CountAsync());
    }

    [Fact]
    public async Task ReschedulingExcludesItselfAndCancellationReleasesTheSlot()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var request = f.Request();
        var created = await f.Service.CreateAsync(request, AppointmentFixture.PatientCaller);
        var moved = await f.Service.RescheduleAsync(created.Id, new() { StartUtc = request.StartUtc, DurationMinutes = 30 }, AppointmentFixture.PatientCaller);
        Assert.Equal(created.StartUtc, moved.StartUtc);
        Assert.Equal(2, moved.StatusHistory.Count);
        var cancelled = await f.Service.CancelAsync(created.Id, new() { Reason = "Patient requested cancellation" }, AppointmentFixture.PatientCaller);
        Assert.Equal(AppointmentStatus.Cancelled, cancelled.Status);
        await f.Service.CreateAsync(request, AppointmentFixture.PatientCaller);
        Assert.Equal(2, await f.Db.Appointments.CountAsync());
    }

    [Fact]
    public async Task EnforcesOwnershipAndDoctorReadOnlyAccess()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        await Assert.ThrowsAsync<ForbiddenException>(() => f.Service.CreateAsync(f.Request(patientId: f.OtherPatient.Id), AppointmentFixture.PatientCaller));
        var created = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        Assert.Equal(created.Id, (await f.Service.GetByIdAsync(created.Id, AppointmentFixture.DoctorCaller)).Id);
        await Assert.ThrowsAsync<ForbiddenException>(() => f.Service.CancelAsync(created.Id, new() { Reason = "Cancel" }, AppointmentFixture.DoctorCaller));
        await Assert.ThrowsAsync<ForbiddenException>(() => f.Service.UpdateStatusAsync(created.Id, new() { Status = AppointmentStatus.Confirmed }, AppointmentFixture.PatientCaller));
        await Assert.ThrowsAsync<ForbiddenException>(() => f.Service.RetryCalendarSyncAsync(created.Id, AppointmentFixture.PatientCaller));
        var patientTwo = new AppointmentCallerContext(TestUsers.Patient2UserId, Roles.Patient, "Other");
        await Assert.ThrowsAsync<ForbiddenException>(() => f.Service.GetByIdAsync(created.Id, patientTwo));
        var list = await f.Service.GetPagedAsync(new() { PatientId = f.Patient.Id }, patientTwo);
        Assert.Empty(list.Items);
    }

    [Theory]
    [InlineData(15, "2030-01-07T08:00:00Z")]
    [InlineData(30, "2029-01-07T08:00:00Z")]
    public async Task RejectsInvalidDurationAndPastStarts(int duration, string start)
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var request = f.Request(DateTimeOffset.Parse(start)); request.DurationMinutes = duration;
        await Assert.ThrowsAsync<ValidationException>(() => f.Service.CreateAsync(request, AppointmentFixture.Admin));
        Assert.Empty(await f.Db.Appointments.ToListAsync());
    }

    [Theory]
    [InlineData("2030-01-07T08:15:00Z")]
    [InlineData("2030-01-07T16:00:00Z")]
    public async Task RejectsUnalignedStartsAndClosedHours(string start)
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.CreateAsync(f.Request(DateTimeOffset.Parse(start)), AppointmentFixture.Admin));
    }

    [Fact]
    public async Task RequiresReferringPhysicianAndConfiguredHours()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        f.Accounts.Register(TestUsers.Ref1UserId, "Doctor One", Roles.Radiologist);
        await Assert.ThrowsAsync<ValidationException>(() => f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin));
        f.Accounts.Register(TestUsers.Ref1UserId, "Doctor One", Roles.ReferringPhysician);
        f.Db.DoctorWorkingHours.RemoveRange(await f.Db.DoctorWorkingHours.Where(h => h.DoctorId == f.Doctor.Id).ToListAsync());
        await f.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin));
    }

    [Fact]
    public async Task AvailabilityShowsBusySlotsAndChecksIgnoreOwnership()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var created = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        var query = new AvailabilityRequest { FromUtc = created.StartUtc, ToUtc = created.EndUtc.AddMinutes(30), DurationMinutes = 30 };
        var slots = await f.Availability.GetSlotsAsync(f.Doctor.Id, query, AppointmentFixture.PatientCaller);
        Assert.False(slots[0].Available); Assert.True(slots[1].Available);
        query.IgnoreAppointmentId = created.Id;
        Assert.All(await f.Availability.GetSlotsAsync(f.Doctor.Id, query, AppointmentFixture.PatientCaller), s => Assert.True(s.Available));
        await Assert.ThrowsAsync<ForbiddenException>(() => f.Availability.GetSlotsAsync(f.Doctor.Id, query, new(TestUsers.Patient2UserId, Roles.Patient, "Other")));
        query.IgnoreAppointmentId = null; query.ToUtc = query.FromUtc!.Value.AddDays(15);
        await Assert.ThrowsAsync<ValidationException>(() => f.Availability.GetSlotsAsync(f.Doctor.Id, query, AppointmentFixture.PatientCaller));
    }

    [Fact]
    public async Task TimeOffBlocksBookingAndCannotInvalidateExistingAppointments()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var start = f.Request().StartUtc!.Value;
        var timeOff = await f.Availability.AddTimeOffAsync(f.Doctor.Id, new() { StartUtc = start, EndUtc = start.AddHours(1) }, AppointmentFixture.Admin);
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin));
        await f.Availability.DeleteTimeOffAsync(f.Doctor.Id, timeOff.Id, AppointmentFixture.Admin);
        await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        await Assert.ThrowsAsync<ConflictException>(() => f.Availability.AddTimeOffAsync(f.Doctor.Id, new() { StartUtc = start, EndUtc = start.AddMinutes(30) }, AppointmentFixture.Admin));
        await Assert.ThrowsAsync<ConflictException>(() => f.Availability.ReplaceWorkingHoursAsync(f.Doctor.Id, new(), AppointmentFixture.Admin));
    }

    [Fact]
    public async Task WorkingHoursRejectOverlappingWindowsAndNonStaffChanges()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var invalid = new WorkingHoursRequest { Hours = [new() { DayOfWeek = DayOfWeek.Monday, StartLocal = new(9, 0), EndLocal = new(12, 0) }, new() { DayOfWeek = DayOfWeek.Monday, StartLocal = new(11, 0), EndLocal = new(14, 0) }] };
        await Assert.ThrowsAsync<ValidationException>(() => f.Availability.ReplaceWorkingHoursAsync(f.Doctor.Id, invalid, AppointmentFixture.Admin));
        await Assert.ThrowsAsync<ForbiddenException>(() => f.Availability.ReplaceWorkingHoursAsync(f.Doctor.Id, new(), AppointmentFixture.DoctorCaller));
        var replaced = await f.Availability.ReplaceWorkingHoursAsync(f.Doctor.Id, new()
        { Hours = [new() { DayOfWeek = DayOfWeek.Monday, StartLocal = new(10, 0), EndLocal = new(14, 0) }] }, AppointmentFixture.Admin);
        Assert.Single(replaced.Hours);
        Assert.Single(await f.Db.DoctorWorkingHours.Where(h => h.DoctorId == f.Doctor.Id).ToListAsync());
    }

    [Fact]
    public async Task StatusWorkflowEnforcesTimingAndTerminalStates()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var a = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.CheckedIn }, AppointmentFixture.Admin));
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.NoShow }, AppointmentFixture.Admin));
        await f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.Confirmed }, AppointmentFixture.Admin);
        f.Clock.Now = new DateTimeOffset(a.StartUtc);
        await f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.CheckedIn }, AppointmentFixture.Admin);
        var completed = await f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.Completed }, AppointmentFixture.Admin);
        Assert.Equal(4, completed.StatusHistory.Count);
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.Scheduled }, AppointmentFixture.Admin));
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.RescheduleAsync(a.Id, new() { StartUtc = f.Clock.Now.AddDays(1) }, AppointmentFixture.Admin));
    }

    [Fact]
    public async Task NoShowReopenRequiresNoteAndChecksReleasedSlot()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        var a = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        f.Clock.Now = new DateTimeOffset(a.EndUtc);
        await f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.NoShow }, AppointmentFixture.Admin);
        await Assert.ThrowsAsync<ValidationException>(() => f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.Scheduled }, AppointmentFixture.Admin));
        var other = new Appointment { PatientId = f.OtherPatient.Id, DoctorId = f.Doctor.Id, StartUtc = a.StartUtc, EndUtc = a.EndUtc };
        f.Db.Appointments.Add(other); await f.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.Scheduled, Note = "Recorded in error" }, AppointmentFixture.Admin));
        f.Db.Appointments.Remove(other); await f.Db.SaveChangesAsync();
        var reopened = await f.Service.UpdateStatusAsync(a.Id, new() { Status = AppointmentStatus.Scheduled, Note = "Recorded in error" }, AppointmentFixture.Admin);
        Assert.Equal(AppointmentStatus.Scheduled, reopened.Status);
    }

    [Fact]
    public async Task ListsArePagedAndFiltersCannotExpandDoctorScope()
    {
        using var f = new AppointmentFixture(); await f.SeedAsync();
        await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        await f.Service.CreateAsync(f.Request(patientId: f.OtherPatient.Id, doctorId: f.OtherDoctor.Id), AppointmentFixture.Admin);
        var own = await f.Service.GetPagedAsync(new() { PageSize = 1 }, AppointmentFixture.DoctorCaller);
        Assert.Equal(1, own.TotalCount); Assert.Single(own.Items);
        var forged = await f.Service.GetPagedAsync(new() { DoctorId = f.OtherDoctor.Id }, AppointmentFixture.DoctorCaller);
        Assert.Empty(forged.Items);
        var all = await f.Service.GetPagedAsync(new() { PageSize = 1 }, AppointmentFixture.Admin);
        Assert.Equal(2, all.TotalCount); Assert.Equal(2, all.TotalPages);
    }

    [Fact]
    public void CairoSlotsRespectDaylightSavingAndOmitInvalidOrAmbiguousWallTimes()
    {
        var time = new AppointmentTime(new AppointmentOptions());
        var windows = Enum.GetValues<DayOfWeek>().Select(d => new DoctorWorkingHours { DayOfWeek = d, StartLocal = new(0, 0), EndLocal = new(23, 59) }).ToList();
        var january = time.GenerateSlots(new(2026, 1, 5, 0, 0, 0, DateTimeKind.Utc), new(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc), windows)
            .First(s => TimeZoneInfo.ConvertTimeFromUtc(s.StartUtc, time.Zone).Hour == 9);
        var july = time.GenerateSlots(new(2026, 7, 6, 0, 0, 0, DateTimeKind.Utc), new(2026, 7, 7, 0, 0, 0, DateTimeKind.Utc), windows)
            .First(s => TimeZoneInfo.ConvertTimeFromUtc(s.StartUtc, time.Zone).Hour == 9);
        Assert.NotEqual(january.StartUtc.Hour, july.StartUtc.Hour);
        foreach (var day in new[] { new DateTime(2026, 4, 23, 0, 0, 0, DateTimeKind.Utc), new DateTime(2026, 10, 29, 0, 0, 0, DateTimeKind.Utc) })
            foreach (var slot in time.GenerateSlots(day, day.AddDays(2), windows))
            {
                var local = TimeZoneInfo.ConvertTimeFromUtc(slot.StartUtc, time.Zone);
                Assert.False(time.Zone.IsInvalidTime(local)); Assert.False(time.Zone.IsAmbiguousTime(local));
                Assert.Equal(TimeSpan.FromMinutes(30), slot.EndUtc - slot.StartUtc);
            }
    }
}
