using AppCore.Common;
using Domain.Appointments;
using Domain.Enums;
using Infrastructure.Calendar;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using Xunit;

namespace HISRadiologyDepartment.Tests;

public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("HIS_TEST_POSTGRES")))
            Skip = "Set HIS_TEST_POSTGRES to a disposable PostgreSQL server where the test user can create databases.";
    }
}

internal sealed class AppointmentPostgresDatabase : IAsyncDisposable
{
    private readonly string _adminConnection;
    private readonly string _database;
    public DbContextOptions<ApplicationDbContext> Options { get; }

    private AppointmentPostgresDatabase(string adminConnection, string database, string connection)
    {
        _adminConnection = adminConnection; _database = database;
        Options = new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql(connection).Options;
    }

    public static async Task<AppointmentPostgresDatabase> CreateAsync(bool migrate = true)
    {
        var builder = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("HIS_TEST_POSTGRES")!) { Database = "postgres", Pooling = false };
        var admin = builder.ConnectionString;
        var database = $"his_test_{Guid.NewGuid():N}";
        await using var connection = new NpgsqlConnection(admin); await connection.OpenAsync();
        await using var command = new NpgsqlCommand($"CREATE DATABASE \"{database}\"", connection);
        await command.ExecuteNonQueryAsync();
        builder.Database = database;
        var result = new AppointmentPostgresDatabase(admin, database, builder.ConnectionString);
        if (migrate)
        {
            try { await using var db = new ApplicationDbContext(result.Options); await db.Database.MigrateAsync(); }
            catch { await result.DisposeAsync(); throw; }
        }
        return result;
    }

    public async ValueTask DisposeAsync()
    {
        // Only the generated database owned by this fixture may be removed.
        if (!_database.StartsWith("his_test_", StringComparison.Ordinal) || _database.Length != 41)
            throw new InvalidOperationException("Unexpected test database name.");
        await using var connection = new NpgsqlConnection(_adminConnection); await connection.OpenAsync();
        await using var command = new NpgsqlCommand($"DROP DATABASE IF EXISTS \"{_database}\" WITH (FORCE)", connection);
        await command.ExecuteNonQueryAsync();
    }
}

public sealed class AppointmentPostgresTests
{
    private static readonly EphemeralDataProtectionProvider Protection = new();
    private const string OldAppointmentMigration = "20261221221632_AddAppointmentsAndExamSourceAppointmentRelationship";

    private static async Task AddConnectionAsync(AppointmentFixture f)
    {
        var protector = Protection.CreateProtector("HISRadiology.GoogleCalendar.Tokens.v1");
        f.Db.GoogleCalendarConnections.Add(new GoogleCalendarConnection
        {
            DoctorId = f.Doctor.Id, ProtectedAccessToken = protector.Protect("access"), ProtectedRefreshToken = protector.Protect("refresh"),
            AccessTokenExpiresAtUtc = f.Clock.Now.UtcDateTime.AddHours(1), ConnectedAtUtc = f.Clock.Now.UtcDateTime
        });
        await f.Db.SaveChangesAsync();
    }

    private static async Task ProcessAsync(AppointmentPostgresDatabase database, AppointmentFixture f, FakeGoogleCalendarClient google, Guid id)
    {
        await using var workerDb = new ApplicationDbContext(database.Options);
        await new CalendarSyncProcessor(workerDb, google, Protection, f.GoogleOptions, f.Clock).ProcessAsync(id, CancellationToken.None);
        f.Db.ChangeTracker.Clear();
    }

    [PostgresFact]
    public async Task FreshMigrationMatchesModelAndSupportsServiceQueries()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var f = new AppointmentFixture(database.Options); await f.SeedAsync();
        Assert.False(f.Db.Database.HasPendingModelChanges());
        var created = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        await Assert.ThrowsAsync<ConflictException>(() => f.Service.CreateAsync(f.Request(patientId: f.OtherPatient.Id), AppointmentFixture.Admin));
        Assert.Single((await f.Service.GetPagedAsync(new(), AppointmentFixture.PatientCaller)).Items);
        Assert.Equal(created.Id, (await f.Service.GetByIdAsync(created.Id, AppointmentFixture.DoctorCaller)).Id);
        var slots = await f.Availability.GetSlotsAsync(f.Doctor.Id, new() { FromUtc = created.StartUtc, ToUtc = created.EndUtc }, AppointmentFixture.PatientCaller);
        Assert.False(Assert.Single(slots).Available);
    }

    [PostgresFact]
    public async Task UpgradePreservesAppointmentExamLink()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync(migrate: false);
        await using var db = new ApplicationDbContext(database.Options);
        await db.GetService<IMigrator>().MigrateAsync(OldAppointmentMigration);
        var patient = Guid.NewGuid(); var doctor = Guid.NewGuid(); var appointment = Guid.NewGuid(); var exam = Guid.NewGuid();
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "Patients" ("Id", "FullName", "DateOfBirth", "Gender", "PhoneNumber", "CreatedAtUtc")
            VALUES ({patient}, 'Legacy patient', DATE '1990-01-01', 0, '01001234567', CURRENT_TIMESTAMP);
            INSERT INTO "Doctors" ("Id", "FullName", "Specialty", "Bio", "YearsOfExperience", "CreatedAtUtc")
            VALUES ({doctor}, 'Legacy doctor', 'Internal Medicine', '', 1, CURRENT_TIMESTAMP);
            INSERT INTO "Appointments" ("Id", "PatientId", "DoctorId", "StartUtc")
            VALUES ({appointment}, {patient}, {doctor}, TIMESTAMPTZ '2030-01-07 08:00:00+00');
            INSERT INTO "RadiologyExams" ("Id", "PatientId", "RequestedById", "Modality", "BodyPart", "ClinicalIndication", "Priority", "Status", "RequestedAtUtc", "ConcurrencyStamp", "SourceAppointmentId")
            VALUES ({exam}, {patient}, {Guid.NewGuid()}, 0, 'Chest', 'Legacy referral', 0, 0, CURRENT_TIMESTAMP, {Guid.NewGuid()}, {appointment});
            """);
        await db.Database.MigrateAsync();
        var migrated = await db.Appointments.Include(a => a.StatusHistory).SingleAsync();
        Assert.Equal(TimeSpan.FromMinutes(30), migrated.EndUtc - migrated.StartUtc);
        Assert.Equal(AppointmentStatus.Scheduled, migrated.Status);
        Assert.Single(migrated.StatusHistory);
        Assert.Equal(appointment, (await db.RadiologyExams.SingleAsync()).SourceAppointmentId);
    }

    [PostgresFact]
    public async Task FailedOutboxInsertRollsBackAppointmentAndHistory()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var f = new AppointmentFixture(database.Options); await f.SeedAsync();
        await f.Db.Database.ExecuteSqlRawAsync("""
            CREATE FUNCTION fail_test_outbox() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'Simulated outbox storage failure'; END $$;
            CREATE TRIGGER fail_test_outbox BEFORE INSERT ON "CalendarOutbox"
            FOR EACH ROW EXECUTE FUNCTION fail_test_outbox();
            """);
        await Assert.ThrowsAsync<DbUpdateException>(() => f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin));
        f.Db.ChangeTracker.Clear();
        Assert.Equal(0, await f.Db.Appointments.CountAsync());
        Assert.Equal(0, await f.Db.AppointmentHistory.CountAsync());
        Assert.Equal(0, await f.Db.CalendarOutbox.CountAsync());
    }

    [PostgresFact]
    public async Task WorkerCreatesUpdatesAndRemovesTheSameEvent()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var f = new AppointmentFixture(database.Options, googleEnabled: true); await f.SeedAsync(); await AddConnectionAsync(f);
        var a = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        Assert.Equal(CalendarSyncStatus.Pending, a.CalendarSync.Status);
        var google = new FakeGoogleCalendarClient();
        await ProcessAsync(database, f, google, a.Id);
        var created = await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin);
        Assert.Equal(CalendarSyncStatus.Synced, created.CalendarSync.Status);
        Assert.Equal(CalendarSyncAction.Created, created.CalendarSync.LastAction);
        var eventId = google.LastEventId;
        await f.Service.RescheduleAsync(a.Id, new() { StartUtc = a.StartUtc.AddHours(1) }, AppointmentFixture.Admin);
        await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(eventId, google.LastEventId);
        Assert.Equal(CalendarSyncAction.Updated, (await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin)).CalendarSync.LastAction);
        await f.Service.CancelAsync(a.Id, new() { Reason = "Patient cancelled" }, AppointmentFixture.Admin);
        await ProcessAsync(database, f, google, a.Id);
        var cancelled = await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin);
        Assert.Equal(CalendarSyncAction.Removed, cancelled.CalendarSync.LastAction);
        Assert.Null(cancelled.CalendarSync.EventUrl);
        Assert.Equal(eventId, google.LastEventId);
        Assert.Equal(1, google.Deletes);
        Assert.All(await f.Db.CalendarOutbox.ToListAsync(), m => Assert.NotNull(m.ProcessedAtUtc));
    }

    [PostgresFact]
    public async Task WorkerRetriesAfterRestartAndCanRetryAnExhaustedFailure()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var f = new AppointmentFixture(database.Options, googleEnabled: true); await f.SeedAsync(); await AddConnectionAsync(f);
        f.GoogleOptions.Value.MaxAttempts = 2;
        var a = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        var google = new FakeGoogleCalendarClient { Failure = new GoogleCalendarException("Provider unavailable.", retryable: true) };
        await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(CalendarSyncStatus.Pending, (await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin)).CalendarSync.Status);
        f.Clock.Now = f.Clock.Now.AddMinutes(1);
        await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(CalendarSyncStatus.Failed, (await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin)).CalendarSync.Status);
        Assert.Equal(2, (await f.Db.CalendarOutbox.SingleAsync()).Attempts);
        google.Failure = null;
        await f.Service.RetryCalendarSyncAsync(a.Id, AppointmentFixture.Admin);
        await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(CalendarSyncStatus.Synced, (await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin)).CalendarSync.Status);
    }

    [PostgresFact]
    public async Task ExpiredTokensRefreshAndRevokedTokensRequireReconnection()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var f = new AppointmentFixture(database.Options, googleEnabled: true); await f.SeedAsync(); await AddConnectionAsync(f);
        var connection = await f.Db.GoogleCalendarConnections.SingleAsync();
        connection.AccessTokenExpiresAtUtc = f.Clock.Now.UtcDateTime; await f.Db.SaveChangesAsync();
        var a = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        var google = new FakeGoogleCalendarClient(); await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(1, google.Refreshes);
        Assert.Equal(CalendarSyncStatus.Synced, (await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin)).CalendarSync.Status);
        google.Failure = new GoogleCalendarException("Reconnect Google Calendar.", requiresReconnection: true);
        await f.Service.RescheduleAsync(a.Id, new() { StartUtc = a.StartUtc.AddHours(1) }, AppointmentFixture.Admin);
        await ProcessAsync(database, f, google, a.Id);
        Assert.True((await f.Db.GoogleCalendarConnections.SingleAsync()).RequiresReconnection);
        Assert.Equal(CalendarSyncStatus.Failed, (await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin)).CalendarSync.Status);
    }

    [PostgresFact]
    public async Task AnInFlightExportCannotMarkANewerRescheduleSynced()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var f = new AppointmentFixture(database.Options, googleEnabled: true); await f.SeedAsync(); await AddConnectionAsync(f);
        var a = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        var google = new FakeGoogleCalendarClient
        {
            DuringExport = async () => { await f.Service.RescheduleAsync(a.Id, new() { StartUtc = a.StartUtc.AddHours(1) }, AppointmentFixture.Admin); }
        };
        await ProcessAsync(database, f, google, a.Id);
        var pending = await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin);
        Assert.Equal(CalendarSyncStatus.Pending, pending.CalendarSync.Status);
        Assert.Equal(1, await f.Db.CalendarOutbox.CountAsync(m => m.ProcessedAtUtc == null));
        google.DuringExport = null;
        await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(CalendarSyncStatus.Synced, (await f.Service.GetByIdAsync(a.Id, AppointmentFixture.Admin)).CalendarSync.Status);
    }

    [PostgresFact]
    public async Task WorkerLeaseSkipsAnActiveExportAndRecoversAfterExpiry()
    {
        await using var database = await AppointmentPostgresDatabase.CreateAsync();
        using var f = new AppointmentFixture(database.Options, googleEnabled: true); await f.SeedAsync(); await AddConnectionAsync(f);
        var a = await f.Service.CreateAsync(f.Request(), AppointmentFixture.Admin);
        var sync = await f.Db.AppointmentCalendarSync.SingleAsync();
        sync.LeaseId = Guid.NewGuid(); sync.LeaseUntilUtc = f.Clock.Now.UtcDateTime.AddMinutes(2); await f.Db.SaveChangesAsync();
        var google = new FakeGoogleCalendarClient(); await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(0, google.Upserts);
        f.Clock.Now = f.Clock.Now.AddMinutes(3); await ProcessAsync(database, f, google, a.Id);
        Assert.Equal(1, google.Upserts);
        Assert.Null((await f.Db.AppointmentCalendarSync.SingleAsync()).LeaseId);
    }
}
