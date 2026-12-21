using System.Text.Json;
using System.Text.Json.Serialization;
using AppCore.Common;
using AppCore.DTOs.RequestDto.Exam;
using AppCore.Services;
using Domain.Doctors;
using Domain.Enums;
using Domain.Patients;
using Infrastructure.Persistence;
using Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace HISRadiologyDepartment.Tests;

public class RadiologyExamWorkflowTests
{
    private sealed class TestFixture : IDisposable
    {
        public string DbName { get; } = $"RadiologyExamTests_{Guid.NewGuid():N}";
        public FakeIdentityAccountService Accounts { get; } = TestUsers.BuildAccounts();
        public ApplicationDbContext Db { get; }
        public UnitOfWork UnitOfWork { get; }
        public RadiologyExamService Service { get; }

        public Patient Patient1 { get; }
        public Patient Patient2 { get; }
        public Doctor Rad1 { get; }
        public Doctor Rad2 { get; }
        public Doctor Ref1 { get; }

        public TestFixture()
        {
            Db = CreateContext(DbName);
            UnitOfWork = new UnitOfWork(Db);
            Service = new RadiologyExamService(UnitOfWork, Accounts);

            Patient1 = new Patient
            {
                FullName = "Omar Hassan",
                DateOfBirth = new DateOnly(1990, 5, 17),
                Gender = Gender.Male,
                PhoneNumber = "01001234567",
                ApplicationUserId = TestUsers.Patient1UserId
            };
            Patient2 = new Patient
            {
                FullName = "Layla Ahmed",
                DateOfBirth = new DateOnly(1988, 3, 22),
                Gender = Gender.Female,
                PhoneNumber = "01007654321",
                ApplicationUserId = TestUsers.Patient2UserId
            };
            Rad1 = new Doctor
            {
                FullName = "Dr. Amira Haddad",
                Specialty = "Diagnostic Radiology",
                Bio = "Senior radiologist",
                YearsOfExperience = 10,
                Email = "amira@his.local",
                ApplicationUserId = TestUsers.Rad1UserId
            };
            Rad2 = new Doctor
            {
                FullName = "Dr. Salma Rashid",
                Specialty = "Neuroradiology",
                Bio = "Neuroimaging specialist",
                YearsOfExperience = 8,
                Email = "salma@his.local",
                ApplicationUserId = TestUsers.Rad2UserId
            };
            Ref1 = new Doctor
            {
                FullName = "Dr. Reem Darwish",
                Specialty = "Internal Medicine",
                Bio = "Referring physician",
                YearsOfExperience = 12,
                Email = "reem@his.local",
                ApplicationUserId = TestUsers.Ref1UserId
            };

            Db.Patients.AddRange(Patient1, Patient2);
            Db.Doctors.AddRange(Rad1, Rad2, Ref1);
            Db.SaveChanges();
        }

        public ApplicationDbContext CreateSeparateContext() => CreateContext(DbName);

        public RadiologyExamService CreateSeparateService(ApplicationDbContext ctx) =>
            new(new UnitOfWork(ctx), Accounts);

        private static ApplicationDbContext CreateContext(string dbName)
        {
            var options = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseInMemoryDatabase(dbName)
                .Options;
            return new ApplicationDbContext(options);
        }

        public CreateExamRequestDto ValidRequest(Guid? patientId = null, Guid? radiologistId = null, ExamModality modality = ExamModality.MRI) => new()
        {
            PatientId = patientId ?? Patient1.Id,
            Modality = modality,
            BodyPart = "Brain",
            ClinicalIndication = "Persistent headaches for 3 weeks.",
            Priority = ExamPriority.Urgent,
            AssignedRadiologistId = radiologistId
        };

        public static SaveExamReportRequestDto ValidReport(bool followUp = false) => new()
        {
            Findings = "No acute intracranial hemorrhage or mass effect.",
            Impression = "Unremarkable brain MRI.",
            Outcome = ReportOutcome.Normal,
            FollowUp = new FollowUpInputDto
            {
                Recommended = followUp,
                Recommendation = followUp ? "Repeat MRI in 6 months." : null,
                FollowUpInDays = followUp ? 180 : null
            }
        };

        public void Dispose() => Db.Dispose();
    }

    // ---------- Creation ----------

    [Fact]
    public async Task Create_ValidRequest_CreatesPendingExamWithInitialHistory()
    {
        using var fx = new TestFixture();

        var created = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);

        Assert.Equal(ExamStatus.Pending, created.Status);
        Assert.Equal(fx.Patient1.Id, created.PatientId);
        Assert.Equal("Omar Hassan", created.PatientName);
        Assert.Equal(TestUsers.Ref1UserId, created.RequestedById);
        Assert.Equal("Dr. Reem Darwish", created.RequestedByName);
        Assert.Equal(ExamModality.MRI, created.Modality);
        Assert.Equal(ExamPriority.Urgent, created.Priority);
        Assert.Null(created.Report);
        var entry = Assert.Single(created.StatusHistory);
        Assert.Equal(ExamStatus.Pending, entry.Status);
        Assert.Equal("Dr. Reem Darwish", entry.ChangedByName);
        Assert.Equal("Exam requested", entry.Note);
    }

    [Fact]
    public async Task Create_NonexistentPatient_ThrowsNotFound()
    {
        using var fx = new TestFixture();

        var req = fx.ValidRequest(patientId: Guid.NewGuid());
        await Assert.ThrowsAsync<NotFoundException>(() => fx.Service.CreateAsync(req, TestUsers.Ref1));
    }

    [Fact]
    public async Task Create_InvalidModalityOrPriority_ThrowsValidation()
    {
        using var fx = new TestFixture();

        var badModality = fx.ValidRequest();
        badModality.Modality = (ExamModality)999;
        var ex1 = await Assert.ThrowsAsync<ValidationException>(() => fx.Service.CreateAsync(badModality, TestUsers.Ref1));
        Assert.Contains("modality", ex1.Errors.Keys);

        var badPriority = fx.ValidRequest();
        badPriority.Priority = (ExamPriority)999;
        var ex2 = await Assert.ThrowsAsync<ValidationException>(() => fx.Service.CreateAsync(badPriority, TestUsers.Ref1));
        Assert.Contains("priority", ex2.Errors.Keys);
    }

    [Fact]
    public async Task Create_UnauthorizedRoles_ThrowsForbidden()
    {
        using var fx = new TestFixture();

        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Rad1));
        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Patient1));
    }

    [Fact]
    public async Task Create_AssigningReferringPhysician_ThrowsValidation()
    {
        using var fx = new TestFixture();

        var req = fx.ValidRequest(radiologistId: fx.Ref1.Id);
        var ex = await Assert.ThrowsAsync<ValidationException>(() => fx.Service.CreateAsync(req, TestUsers.Staff));
        Assert.Contains("assignedRadiologistId", ex.Errors.Keys);
    }

    // ---------- Status Transitions ----------

    [Fact]
    public async Task Transitions_ValidForwardFlow_RecordsAppendedHistory()
    {
        using var fx = new TestFixture();
        var exam = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);

        var checkedIn = await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.CheckedIn, Note = "Arrived at desk" }, TestUsers.Staff);
        Assert.Equal(ExamStatus.CheckedIn, checkedIn.Status);
        Assert.Null(checkedIn.AssignedRadiologistId); // Staff never claims

        var inProgress = await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.InProgress, Note = "Scan started" }, TestUsers.Rad1);
        Assert.Equal(ExamStatus.InProgress, inProgress.Status);
        Assert.Equal(fx.Rad1.Id, inProgress.AssignedRadiologistId); // Radiologist claims atomically

        var awaiting = await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.AwaitingReview, Note = "Images ready" }, TestUsers.Rad1);
        Assert.Equal(ExamStatus.AwaitingReview, awaiting.Status);
        Assert.Equal(4, awaiting.StatusHistory.Count);
        Assert.Equal("Arrived at desk", awaiting.StatusHistory[1].Note);
        Assert.Equal("Scan started", awaiting.StatusHistory[2].Note);
    }

    [Fact]
    public async Task Transitions_SkippingStages_ThrowsConflictAndDoesNotAppendHistory()
    {
        using var fx = new TestFixture();
        var exam = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);

        await Assert.ThrowsAsync<ConflictException>(() =>
            fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.InProgress }, TestUsers.Staff));

        await Assert.ThrowsAsync<ConflictException>(() =>
            fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.AwaitingReview }, TestUsers.Staff));

        var after = await fx.Service.GetByIdAsync(exam.Id, TestUsers.Staff);
        Assert.Equal(ExamStatus.Pending, after.Status);
        Assert.Single(after.StatusHistory);
    }

    [Fact]
    public async Task Transitions_FinalizeWithoutReport_ThrowsConflict()
    {
        using var fx = new TestFixture();
        var exam = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);
        await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.CheckedIn }, TestUsers.Staff);
        await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.InProgress }, TestUsers.Rad1);
        await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.AwaitingReview }, TestUsers.Rad1);

        await Assert.ThrowsAsync<ConflictException>(() =>
            fx.Service.FinalizeReportAsync(exam.Id, null, TestUsers.Rad1));
    }

    [Fact]
    public async Task Transitions_CancelRules_EnforceReasonRoleAndTerminalState()
    {
        using var fx = new TestFixture();
        var exam = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);

        // Missing reason fails
        await Assert.ThrowsAsync<ValidationException>(() =>
            fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.Cancelled, Note = " " }, TestUsers.Staff));

        // Another referring physician cannot cancel
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.Cancelled, Note = "Not mine" }, TestUsers.Ref2));

        // Requesting physician can cancel Pending exam with reason
        var cancelled = await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.Cancelled, Note = "Ordered in error" }, TestUsers.Ref1);
        Assert.Equal(ExamStatus.Cancelled, cancelled.Status);

        // Cancelled cannot restart
        await Assert.ThrowsAsync<ConflictException>(() =>
            fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.CheckedIn }, TestUsers.Staff));
    }

    // ---------- Reports & Authorization ----------

    [Fact]
    public async Task Report_DraftUpdateFinalizeAndImmutability()
    {
        using var fx = new TestFixture();
        var exam = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);
        await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.CheckedIn }, TestUsers.Staff);
        await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.InProgress }, TestUsers.Staff);

        // Cannot save report before AwaitingReview
        await Assert.ThrowsAsync<ConflictException>(() =>
            fx.Service.SaveReportAsync(exam.Id, TestFixture.ValidReport(), TestUsers.Rad1));

        await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.AwaitingReview }, TestUsers.Staff);

        // Non-radiologists cannot save report
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            fx.Service.SaveReportAsync(exam.Id, TestFixture.ValidReport(), TestUsers.Staff));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            fx.Service.SaveReportAsync(exam.Id, TestFixture.ValidReport(), TestUsers.Admin));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            fx.Service.SaveReportAsync(exam.Id, TestFixture.ValidReport(), TestUsers.Ref1));

        // Invalid follow-up rejected
        var badFollowUp = TestFixture.ValidReport(followUp: true);
        badFollowUp.FollowUp!.Recommendation = " ";
        var vex = await Assert.ThrowsAsync<ValidationException>(() =>
            fx.Service.SaveReportAsync(exam.Id, badFollowUp, TestUsers.Rad1));
        Assert.Contains("recommendation", vex.Errors.Keys);

        // Save draft (claims unassigned exam!)
        var draft = await fx.Service.SaveReportAsync(exam.Id, TestFixture.ValidReport(), TestUsers.Rad1);
        Assert.NotNull(draft.Report);
        Assert.Null(draft.Report!.FinalizedAtUtc);
        Assert.Equal(fx.Rad1.Id, draft.AssignedRadiologistId);

        // Update draft
        var updatedInput = TestFixture.ValidReport(followUp: true);
        updatedInput.Outcome = ReportOutcome.Abnormal;
        updatedInput.Findings = "Small focal lesion noted.";
        var updated = await fx.Service.SaveReportAsync(exam.Id, updatedInput, TestUsers.Rad1);
        Assert.Equal(ReportOutcome.Abnormal, updated.Report!.Outcome);
        Assert.Equal("Small focal lesion noted.", updated.Report.Findings);
        Assert.True(updated.Report.FollowUp.Recommended);
        Assert.Equal(180, updated.Report.FollowUp.FollowUpInDays);

        // Staff & Admin cannot finalize
        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.FinalizeReportAsync(exam.Id, null, TestUsers.Staff));
        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.FinalizeReportAsync(exam.Id, null, TestUsers.Admin));

        // Radiologist finalizes
        var finalized = await fx.Service.FinalizeReportAsync(exam.Id, "Report reviewed and finalized", TestUsers.Rad1);
        Assert.Equal(ExamStatus.ReportFinalized, finalized.Status);
        Assert.NotNull(finalized.Report!.FinalizedAtUtc);
        Assert.Equal(1, await fx.Db.ExamReports.CountAsync(r => r.ExamId == exam.Id));

        // Finalized report cannot be edited or status-changed
        await Assert.ThrowsAsync<ConflictException>(() =>
            fx.Service.SaveReportAsync(exam.Id, TestFixture.ValidReport(), TestUsers.Rad1));
        await Assert.ThrowsAsync<ConflictException>(() =>
            fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.AwaitingReview }, TestUsers.Admin));
    }

    [Fact]
    public async Task Authorization_RoleBasedScopingAndPatientPrivacy()
    {
        using var fx = new TestFixture();
        var exam1 = await fx.Service.CreateAsync(fx.ValidRequest(fx.Patient1.Id), TestUsers.Ref1);
        var exam2 = await fx.Service.CreateAsync(fx.ValidRequest(fx.Patient2.Id), TestUsers.Ref2);

        // Pending exam hidden from radiologist
        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.GetByIdAsync(exam1.Id, TestUsers.Rad1));
        var radPendingList = await fx.Service.GetPagedAsync(new ExamSearchDto(), TestUsers.Rad1);
        Assert.Empty(radPendingList.Items);

        // Referring physician only sees own
        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.GetByIdAsync(exam2.Id, TestUsers.Ref1));

        // Check in exam1 and move to AwaitingReview with draft
        await fx.Service.UpdateStatusAsync(exam1.Id, new() { Status = ExamStatus.CheckedIn, Note = "Internal desk note" }, TestUsers.Staff);
        await fx.Service.UpdateStatusAsync(exam1.Id, new() { Status = ExamStatus.InProgress }, TestUsers.Rad1);
        await fx.Service.UpdateStatusAsync(exam1.Id, new() { Status = ExamStatus.AwaitingReview }, TestUsers.Rad1);
        await fx.Service.SaveReportAsync(exam1.Id, TestFixture.ValidReport(), TestUsers.Rad1);

        // Rad2 cannot access exam1 claimed by Rad1
        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.GetByIdAsync(exam1.Id, TestUsers.Rad2));

        // Patient1 cannot see draft exam yet
        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.GetByIdAsync(exam1.Id, TestUsers.Patient1));
        var patientDraftList = await fx.Service.GetPagedAsync(new ExamSearchDto(), TestUsers.Patient1);
        Assert.Empty(patientDraftList.Items);

        // Finalize -> Patient1 can view, internal notes redacted, Patient2 still forbidden
        await fx.Service.FinalizeReportAsync(exam1.Id, "Finalized audit note", TestUsers.Rad1);

        var patientView = await fx.Service.GetByIdAsync(exam1.Id, TestUsers.Patient1);
        Assert.NotNull(patientView.Report);
        Assert.NotNull(patientView.Report!.FinalizedAtUtc);
        Assert.All(patientView.StatusHistory, h => Assert.Null(h.Note));
        Assert.All(patientView.StatusHistory, h => Assert.Equal(string.Empty, h.ChangedByName));

        await Assert.ThrowsAsync<ForbiddenException>(() => fx.Service.GetByIdAsync(exam1.Id, TestUsers.Patient2));
    }

    // ---------- Concurrency ----------

    [Fact]
    public async Task Concurrency_TwoRadiologistsClaimingSameExam_SecondFails()
    {
        using var fx = new TestFixture();
        var exam = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);
        await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.CheckedIn }, TestUsers.Staff);

        using var ctx1 = fx.CreateSeparateContext();
        using var ctx2 = fx.CreateSeparateContext();

        var e1 = await ctx1.RadiologyExams.FirstAsync(e => e.Id == exam.Id);
        var e2 = await ctx2.RadiologyExams.FirstAsync(e => e.Id == exam.Id);

        // First radiologist claims and saves
        e1.AssignedRadiologistId = fx.Rad1.Id;
        e1.Status = ExamStatus.InProgress;
        e1.ConcurrencyStamp = Guid.CreateVersion7();
        ctx1.ExamStatusHistory.Add(new Domain.Exams.ExamStatusHistory
        {
            ExamId = e1.Id,
            Status = ExamStatus.InProgress,
            ChangedByUserId = TestUsers.Rad1UserId
        });
        await ctx1.SaveChangesAsync();

        // Second radiologist attempts stale claim -> DbUpdateConcurrencyException
        e2.AssignedRadiologistId = fx.Rad2.Id;
        e2.Status = ExamStatus.InProgress;
        e2.ConcurrencyStamp = Guid.CreateVersion7();
        ctx2.ExamStatusHistory.Add(new Domain.Exams.ExamStatusHistory
        {
            ExamId = e2.Id,
            Status = ExamStatus.InProgress,
            ChangedByUserId = TestUsers.Rad2UserId
        });
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => ctx2.SaveChangesAsync());
    }

    // ---------- Filtering, Pagination & Wire Contract ----------

    [Fact]
    public async Task SearchAndWireSerialization_MatchPhase2Contract()
    {
        using var fx = new TestFixture();
        var req1 = fx.ValidRequest(fx.Patient1.Id, modality: ExamModality.MRI);
        req1.Priority = ExamPriority.Critical;
        req1.SourceAppointmentId = null;
        var e1 = await fx.Service.CreateAsync(req1, TestUsers.Ref1);
        var e2 = await fx.Service.CreateAsync(fx.ValidRequest(fx.Patient2.Id, modality: ExamModality.CT), TestUsers.Ref1);

        var filtered = await fx.Service.GetPagedAsync(new ExamSearchDto { Modality = ExamModality.CT, Page = 1, PageSize = 10 }, TestUsers.Staff);
        var ctExam = Assert.Single(filtered.Items);
        Assert.Equal(e2.Id, ctExam.Id);

        var searched = await fx.Service.GetPagedAsync(new ExamSearchDto { Search = "omar", Page = 1, PageSize = 1 }, TestUsers.Admin);
        Assert.Equal(1, searched.TotalCount);
        Assert.Equal(e1.Id, searched.Items.Single().Id);

        Assert.Null(e1.SourceAppointmentId);
        Assert.Null(e1.SourceAppointment);

        // Verify JSON matches frontend camelCase + string enums contract
        var jsonOpts = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        jsonOpts.Converters.Add(new JsonStringEnumConverter());
        var json = JsonSerializer.Serialize(e1, jsonOpts);
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;

        Assert.Equal("MRI", root.GetProperty("modality").GetString());
        Assert.Equal("Critical", root.GetProperty("priority").GetString());
        Assert.Equal("Pending", root.GetProperty("status").GetString());
        Assert.True(root.TryGetProperty("patientName", out _));
        Assert.True(root.TryGetProperty("requestedByName", out _));
        Assert.True(root.TryGetProperty("assignedRadiologistName", out _));
        Assert.Equal(JsonValueKind.Null, root.GetProperty("sourceAppointmentId").ValueKind);
        Assert.Equal(JsonValueKind.Null, root.GetProperty("sourceAppointment").ValueKind);
        Assert.True(root.TryGetProperty("requestedAtUtc", out _));
        Assert.True(root.TryGetProperty("scheduledAtUtc", out _));
        Assert.True(root.TryGetProperty("report", out _));
        Assert.True(root.TryGetProperty("statusHistory", out _));
    }

    // ---------- Complete Patient Journey (§10) ----------

    [Fact]
    public async Task CompletePatientJourney_EndToEnd()
    {
        using var fx = new TestFixture();

        // 1-3: Referring physician creates MRI request -> Pending
        var exam = await fx.Service.CreateAsync(fx.ValidRequest(), TestUsers.Ref1);
        Assert.Equal(ExamStatus.Pending, exam.Status);

        // 4: Staff retrieves pending exams
        var pending = await fx.Service.GetPagedAsync(new ExamSearchDto { Status = ExamStatus.Pending }, TestUsers.Staff);
        Assert.Single(pending.Items);

        // 5-6: Staff checks patient in
        exam = await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.CheckedIn, Note = "Patient checked in" }, TestUsers.Staff);
        Assert.Equal(ExamStatus.CheckedIn, exam.Status);

        // 7-9: Radiologist starts (claims) exam and sends for review
        exam = await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.InProgress }, TestUsers.Rad1);
        exam = await fx.Service.UpdateStatusAsync(exam.Id, new() { Status = ExamStatus.AwaitingReview }, TestUsers.Rad1);

        // 10-14: Radiologist saves draft report
        exam = await fx.Service.SaveReportAsync(exam.Id, TestFixture.ValidReport(followUp: true), TestUsers.Rad1);
        Assert.Null(exam.Report!.FinalizedAtUtc);

        // 15-16: Radiologist finalizes report -> ReportFinalized
        exam = await fx.Service.FinalizeReportAsync(exam.Id, "Final sign-off", TestUsers.Rad1);
        Assert.Equal(ExamStatus.ReportFinalized, exam.Status);
        Assert.NotNull(exam.Report!.FinalizedAtUtc);
        Assert.Equal(5, exam.StatusHistory.Count);

        // 17-18: Patient views finalized exam & report
        var history = await fx.Service.GetPagedAsync(new ExamSearchDto { PatientId = fx.Patient1.Id }, TestUsers.Patient1);
        var item = Assert.Single(history.Items);
        Assert.Equal(exam.Id, item.Id);
        Assert.NotNull(item.Report?.FinalizedAtUtc);
        Assert.Equal(ReportOutcome.Normal, item.Report!.Outcome);
        Assert.True(item.Report.FollowUp.Recommended);
    }
}
