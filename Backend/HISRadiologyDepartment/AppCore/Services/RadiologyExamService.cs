using AppCore.Common;
using AppCore.DTOs.RequestDto.Exam;
using AppCore.DTOs.ResponseDto;
using AppCore.DTOs.ResponseDto.Exam;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Specifications;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Enums;
using Domain.Exams;
using Domain.Patients;
using Domain.Radiology_Scans;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AppCore.Services;

public class RadiologyExamService : IRadiologyExamService
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IIdentityAccountService _accounts;

    public RadiologyExamService(
        IUnitOfWork unitOfWork,
        IIdentityAccountService accounts)
    {
        _unitOfWork = unitOfWork;
        _accounts = accounts;
    }

    public async Task<ExamResponseDto> CreateAsync(CreateExamRequestDto dto, ExamCallerContext caller)
    {
        if (caller.Role is not (Roles.Administrator or Roles.Staff or Roles.ReferringPhysician))
            throw new ForbiddenException("Only administrators, staff, and referring physicians can request examinations.");

        var errors = new Dictionary<string, string[]>();

        if (!dto.PatientId.HasValue || dto.PatientId.Value == Guid.Empty)
            errors["patientId"] = ["Patient is required."];

        if (!dto.Modality.HasValue || !Enum.IsDefined(dto.Modality.Value))
            errors["modality"] = ["Choose a supported modality (MRI, CT, XRay, Ultrasound)."];

        var bodyPart = dto.BodyPart?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(bodyPart))
            errors["bodyPart"] = ["Body part is required."];
        else if (bodyPart.Length > 100)
            errors["bodyPart"] = ["Body part cannot exceed 100 characters."];

        var clinicalIndication = dto.ClinicalIndication?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(clinicalIndication))
            errors["clinicalIndication"] = ["Clinical indication is required."];
        else if (clinicalIndication.Length > 1000)
            errors["clinicalIndication"] = ["Clinical indication cannot exceed 1000 characters."];

        if (!dto.Priority.HasValue || !Enum.IsDefined(dto.Priority.Value))
            errors["priority"] = ["Choose a valid priority (Routine, Urgent, Critical)."];

        if (errors.Count > 0)
            throw new ValidationException(errors);

        var patient = await _unitOfWork.Repository<Patient>().GetByIdAsync(dto.PatientId!.Value)
            ?? throw new NotFoundException("Patient not found.");

        Doctor? assignedRadiologist = null;
        if (dto.AssignedRadiologistId.HasValue)
        {
            assignedRadiologist = await _unitOfWork.Repository<Doctor>().GetByIdAsync(dto.AssignedRadiologistId.Value);
            if (assignedRadiologist is null)
                throw new NotFoundException("Assigned radiologist not found.");

            if (!assignedRadiologist.ApplicationUserId.HasValue)
                throw new ValidationException("assignedRadiologistId", "Assigned doctor is not linked to an active radiologist account.");

            var doctorRole = await _accounts.GetRoleAsync(assignedRadiologist.ApplicationUserId.Value);
            if (doctorRole != Roles.Radiologist)
                throw new ValidationException("assignedRadiologistId", "Assigned doctor must have the Radiologist role.");
        }

        Appointment? sourceAppointment = null;
        if (dto.SourceAppointmentId.HasValue)
        {
            sourceAppointment = await _unitOfWork.Repository<Appointment>()
                .GetByIdAsync(dto.SourceAppointmentId.Value);
            if (sourceAppointment is null)
                throw new NotFoundException("Source appointment not found.");

            if (sourceAppointment.PatientId != patient.Id)
                throw new ValidationException("sourceAppointmentId", "The source appointment belongs to a different patient.");

            var sourceDoctor = await _unitOfWork.Repository<Doctor>()
                .GetByIdAsync(sourceAppointment.DoctorId);
            if (sourceDoctor is null)
                throw new NotFoundException("The source appointment's doctor is unavailable.");
            sourceAppointment.Doctor = sourceDoctor;
        }

        var now = DateTime.UtcNow;
        var exam = new RadiologyExam
        {
            PatientId = patient.Id,
            Patient = patient,
            RequestedById = caller.UserId,
            AssignedRadiologistId = assignedRadiologist?.Id,
            AssignedRadiologist = assignedRadiologist,
            Modality = dto.Modality!.Value,
            BodyPart = bodyPart,
            ClinicalIndication = clinicalIndication,
            Priority = dto.Priority!.Value,
            SourceAppointmentId = dto.SourceAppointmentId,
            SourceAppointment = sourceAppointment,
            Status = ExamStatus.Pending,
            RequestedAtUtc = now,
            ScheduledAtUtc = NormalizeUtc(dto.ScheduledAtUtc),
            ConcurrencyStamp = Guid.CreateVersion7()
        };

        var initialHistory = new ExamStatusHistory
        {
            ExamId = exam.Id,
            Status = ExamStatus.Pending,
            ChangedAtUtc = now,
            ChangedByUserId = caller.UserId,
            Note = "Exam requested"
        };

        await _unitOfWork.Repository<RadiologyExam>().AddAsync(exam);
        await _unitOfWork.Repository<ExamStatusHistory>().AddAsync(initialHistory);
        await _unitOfWork.SaveChangesAsync();

        exam.StatusHistory = [initialHistory];
        return (await MapToResponsesAsync([exam], caller)).Single();
    }

    public async Task<ExamResponseDto> GetByIdAsync(Guid id, ExamCallerContext caller)
    {
        var (doctorId, patientId) = await ResolveLinkedIdsAsync(caller);
        var exam = await _unitOfWork.Repository<RadiologyExam>()
            .GetEntityWithSpecAsync(new ExamSpecification(id))
            ?? throw new NotFoundException("Exam not found.");

        EnsureCanView(exam, caller, doctorId, patientId);
        return (await MapToResponsesAsync([exam], caller)).Single();
    }

    public async Task<PagedResponse<ExamResponseDto>> GetPagedAsync(ExamSearchDto query, ExamCallerContext caller)
    {
        if (caller.Role is not (Roles.Administrator or Roles.Staff or Roles.Radiologist or Roles.ReferringPhysician or Roles.Patient))
            throw new ForbiddenException();

        var (doctorId, patientId) = await ResolveLinkedIdsAsync(caller);

        var spec = new ExamSpecification(query, caller.Role, caller.UserId, doctorId, patientId);
        var repo = _unitOfWork.Repository<RadiologyExam>();

        var exams = await repo.ListAsync(spec);
        var totalCount = await repo.CountAsync(spec);

        var items = await MapToResponsesAsync(exams, caller);

        return new PagedResponse<ExamResponseDto>
        {
            Items = items,
            Page = query.Page,
            PageSize = query.PageSize,
            TotalCount = totalCount
        };
    }

    public async Task<ExamResponseDto> UpdateStatusAsync(Guid id, UpdateExamStatusRequestDto dto, ExamCallerContext caller)
    {
        if (!dto.Status.HasValue || !Enum.IsDefined(dto.Status.Value))
            throw new ValidationException("status", "Choose a valid examination status.");

        var target = dto.Status.Value;
        var note = string.IsNullOrWhiteSpace(dto.Note) ? null : dto.Note.Trim();
        if (note is { Length: > 500 })
            throw new ValidationException("note", "Note cannot exceed 500 characters.");

        var (doctorId, patientId) = await ResolveLinkedIdsAsync(caller);
        var exam = await _unitOfWork.Repository<RadiologyExam>()
            .GetEntityWithSpecAsync(new ExamSpecification(id))
            ?? throw new NotFoundException("Exam not found.");

        EnsureCanView(exam, caller, doctorId, patientId);

        if (!ExamWorkflowRules.IsValidTransition(exam.Status, target))
        {
            throw new ConflictException(
                exam.Status switch
                {
                    ExamStatus.ReportFinalized => "This examination is already finalized and can no longer change status.",
                    ExamStatus.Cancelled => "This examination is cancelled and cannot be restarted.",
                    _ when target == ExamStatus.Cancelled => "Only Pending or CheckedIn examinations can be cancelled.",
                    _ => $"An exam that is {exam.Status} cannot move to {target}. The workflow only moves one stage forward."
                });
        }

        var isRequester = exam.RequestedById == caller.UserId;
        if (!ExamWorkflowRules.CanRolePerformTransition(caller.Role, exam.Status, target, isRequester))
            throw new ForbiddenException($"Role '{caller.Role}' is not authorized to move this examination to {target}.");

        if (target == ExamStatus.Cancelled && (note is null || note.Length < ExamWorkflowRules.MinCancellationNoteLength))
        {
            throw new ValidationException(
                "note",
                $"A cancellation reason of at least {ExamWorkflowRules.MinCancellationNoteLength} characters is required.");
        }

        var now = DateTime.UtcNow;

        if (target == ExamStatus.ReportFinalized)
        {
            if (exam.Report is null)
                throw new ConflictException("A report with findings and an impression is required before finalizing.");

            if (exam.Report.FinalizedAtUtc.HasValue)
                throw new ConflictException("This report is already finalized.");

            var reportErrors = ExamWorkflowRules.ValidateReport(
                exam.Report.Findings,
                exam.Report.Impression,
                exam.Report.Outcome,
                new FollowUpInputDto
                {
                    Recommended = exam.Report.FollowUpRecommended,
                    Recommendation = exam.Report.FollowUpRecommendation,
                    FollowUpInDays = exam.Report.FollowUpInDays
                });

            if (reportErrors.Count > 0)
                throw new ConflictException("The report is incomplete. Add findings, impression, outcome, and valid follow-up details before finalizing.");

            exam.Report.FinalizedAtUtc = now;
            exam.Report.UpdatedAtUtc = now;
        }

        // Working an unassigned exam as a Radiologist claims it atomically in the same transaction.
        if (ExamWorkflowRules.ShouldRadiologistClaim(caller.Role, target) && !exam.AssignedRadiologistId.HasValue)
        {
            if (!doctorId.HasValue)
                throw new ForbiddenException("No doctor record is linked to this radiologist account.");

            var radiologist = await _unitOfWork.Repository<Doctor>().GetByIdAsync(doctorId.Value)
                ?? throw new ForbiddenException("No doctor record is linked to this radiologist account.");

            exam.AssignedRadiologistId = radiologist.Id;
            exam.AssignedRadiologist = radiologist;
        }

        exam.Status = target;
        exam.ConcurrencyStamp = Guid.CreateVersion7();

        var history = new ExamStatusHistory
        {
            ExamId = exam.Id,
            Status = target,
            ChangedAtUtc = now,
            ChangedByUserId = caller.UserId,
            Note = note
        };

        await _unitOfWork.Repository<ExamStatusHistory>().AddAsync(history);
        await _unitOfWork.SaveChangesAsync();

        if (!exam.StatusHistory.Any(h => h.Id == history.Id))
            exam.StatusHistory.Add(history);

        return (await MapToResponsesAsync([exam], caller)).Single();
    }

    public async Task<ExamResponseDto> SaveReportAsync(Guid id, SaveExamReportRequestDto dto, ExamCallerContext caller)
    {
        if (caller.Role != Roles.Radiologist)
            throw new ForbiddenException("Only radiologists can author or update radiology reports.");

        var (doctorId, patientId) = await ResolveLinkedIdsAsync(caller);
        if (!doctorId.HasValue)
            throw new ForbiddenException("No doctor record is linked to this radiologist account.");

        var exam = await _unitOfWork.Repository<RadiologyExam>()
            .GetEntityWithSpecAsync(new ExamSpecification(id))
            ?? throw new NotFoundException("Exam not found.");

        EnsureCanView(exam, caller, doctorId, patientId);

        if (exam.Status != ExamStatus.AwaitingReview)
        {
            throw new ConflictException(exam.Status switch
            {
                ExamStatus.ReportFinalized => "This report is finalized and can no longer be edited.",
                ExamStatus.Cancelled => "Cannot write a report for a cancelled examination.",
                _ => "A report can only be written once the exam is awaiting review."
            });
        }

        if (exam.Report?.FinalizedAtUtc is not null)
            throw new ConflictException("This report is finalized and can no longer be edited.");

        var validationErrors = ExamWorkflowRules.ValidateReport(dto.Findings, dto.Impression, dto.Outcome, dto.FollowUp);
        if (validationErrors.Count > 0)
            throw new ValidationException(validationErrors);

        var now = DateTime.UtcNow;

        // Claim unassigned exam atomically when saving its report.
        if (!exam.AssignedRadiologistId.HasValue)
        {
            var radiologist = await _unitOfWork.Repository<Doctor>().GetByIdAsync(doctorId.Value)
                ?? throw new ForbiddenException("No doctor record is linked to this radiologist account.");

            exam.AssignedRadiologistId = radiologist.Id;
            exam.AssignedRadiologist = radiologist;
        }

        exam.ConcurrencyStamp = Guid.CreateVersion7();

        var followUpRecommended = dto.FollowUp?.Recommended ?? false;
        var followUpRecommendation = followUpRecommended ? dto.FollowUp?.Recommendation?.Trim() : null;
        var followUpInDays = followUpRecommended ? dto.FollowUp?.FollowUpInDays : null;

        if (exam.Report is null)
        {
            var report = new ExamReport
            {
                ExamId = exam.Id,
                Findings = dto.Findings.Trim(),
                Impression = dto.Impression.Trim(),
                Outcome = dto.Outcome!.Value,
                FollowUpRecommended = followUpRecommended,
                FollowUpRecommendation = followUpRecommendation,
                FollowUpInDays = followUpInDays,
                AuthorId = caller.UserId,
                UpdatedAtUtc = now,
                FinalizedAtUtc = null
            };

            await _unitOfWork.Repository<ExamReport>().AddAsync(report);
            exam.Report = report;
        }
        else
        {
            exam.Report.Findings = dto.Findings.Trim();
            exam.Report.Impression = dto.Impression.Trim();
            exam.Report.Outcome = dto.Outcome!.Value;
            exam.Report.FollowUpRecommended = followUpRecommended;
            exam.Report.FollowUpRecommendation = followUpRecommendation;
            exam.Report.FollowUpInDays = followUpInDays;
            exam.Report.AuthorId = caller.UserId;
            exam.Report.UpdatedAtUtc = now;
        }

        await _unitOfWork.SaveChangesAsync();

        return (await MapToResponsesAsync([exam], caller)).Single();
    }

    public Task<ExamResponseDto> FinalizeReportAsync(Guid id, string? note, ExamCallerContext caller) =>
        UpdateStatusAsync(id, new UpdateExamStatusRequestDto
        {
            Status = ExamStatus.ReportFinalized,
            Note = note
        }, caller);

  
    public async Task<int> Count()
    {
        return await _unitOfWork.Repository<RadiologyExam>().CountAsync(e=>e.Status==ExamStatus.InProgress);
    }

    public async Task<List<CountByResponseDto>> CountByStatusAsync(DateTimeOffset? from, DateTimeOffset? to)
    {
        var result = await RequestedBetween(from, to).GroupBy(e => e.Status)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToListAsync();
        return result.OrderBy(group => group.Key)
            .Select(group => new CountByResponseDto(group.Key.ToString(), group.Count)).ToList();
    }

    public async Task<List<CountByResponseDto>> CountByModalityAsync(DateTimeOffset? from, DateTimeOffset? to)
    {
        var result = await RequestedBetween(from, to).GroupBy(e => e.Modality)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToListAsync();
        return result.OrderBy(group => group.Key)
            .Select(group => new CountByResponseDto(group.Key.ToString(), group.Count)).ToList();
    }

    private IQueryable<RadiologyExam> RequestedBetween(DateTimeOffset? from, DateTimeOffset? to)
    {
        var query = _unitOfWork.Repository<RadiologyExam>().QuerySync();
        if (from.HasValue)
        {
            var fromUtc = from.Value.UtcDateTime;
            query = query.Where(e => e.RequestedAtUtc >= fromUtc);
        }
        if (to.HasValue)
        {
            var toUtc = to.Value.UtcDateTime;
            query = query.Where(e => e.RequestedAtUtc < toUtc);
        }
        return query;
    }

    private async Task<(Guid? DoctorId, Guid? PatientId)> ResolveLinkedIdsAsync(ExamCallerContext caller)
    {
        Guid? doctorId = null;
        Guid? patientId = null;

        if (caller.Role is Roles.Radiologist or Roles.ReferringPhysician)
        {
            var doctor = await _unitOfWork.Repository<Doctor>()
                .FirstOrDefaultAsync(d => d.ApplicationUserId == caller.UserId);
            doctorId = doctor?.Id;
        }
        else if (caller.Role == Roles.Patient)
        {
            var patient = await _unitOfWork.Repository<Patient>()
                .FirstOrDefaultAsync(p => p.ApplicationUserId == caller.UserId);
            patientId = patient?.Id;
        }

        return (doctorId, patientId);
    }

    private static void EnsureCanView(RadiologyExam exam, ExamCallerContext caller, Guid? callerDoctorId, Guid? callerPatientId)
    {
        switch (caller.Role)
        {
            case Roles.Administrator:
            case Roles.Staff:
                return;

            case Roles.Radiologist:
                if (!ExamWorkflowRules.IsInRadiologistQueue(exam.Status, exam.AssignedRadiologistId, callerDoctorId))
                    throw new ForbiddenException("You do not have access to this examination.");
                return;

            case Roles.ReferringPhysician:
                if (exam.RequestedById != caller.UserId)
                    throw new ForbiddenException("You do not have access to this examination.");
                return;

            case Roles.Patient:
                if (!callerPatientId.HasValue
                    || exam.PatientId != callerPatientId.Value
                    || exam.Status != ExamStatus.ReportFinalized
                    || exam.Report?.FinalizedAtUtc is null)
                {
                    throw new ForbiddenException("You do not have access to this examination.");
                }
                return;

            default:
                throw new ForbiddenException("You do not have access to this examination.");
        }
    }

    private async Task<IReadOnlyList<ExamResponseDto>> MapToResponsesAsync(
        IReadOnlyList<RadiologyExam> exams,
        ExamCallerContext caller)
    {
        if (exams.Count == 0)
            return [];

        var userIds = new HashSet<Guid>();
        foreach (var e in exams)
        {
            userIds.Add(e.RequestedById);
            if (e.Report is not null)
                userIds.Add(e.Report.AuthorId);
            foreach (var h in e.StatusHistory)
                userIds.Add(h.ChangedByUserId);
        }

        var names = await _accounts.GetFullNamesAsync(userIds);
        string ResolveName(Guid id) =>
            names.TryGetValue(id, out var n) && !string.IsNullOrWhiteSpace(n)
                ? n
                : (id == caller.UserId && !string.IsNullOrWhiteSpace(caller.FullName) ? caller.FullName : "Unknown user");

        var isPatient = caller.Role == Roles.Patient;

        return exams.Select(e =>
        {
            // Defense in depth: patients never receive draft reports or internal staff notes.
            var visibleReport = e.Report is not null && (!isPatient || (e.Status == ExamStatus.ReportFinalized && e.Report.FinalizedAtUtc.HasValue))
                ? new ExamReportResponseDto
                {
                    Findings = e.Report.Findings,
                    Impression = e.Report.Impression,
                    Outcome = e.Report.Outcome,
                    FollowUp = new FollowUpResponseDto
                    {
                        Recommended = e.Report.FollowUpRecommended,
                        Recommendation = e.Report.FollowUpRecommendation,
                        FollowUpInDays = e.Report.FollowUpInDays
                    },
                    AuthorName = ResolveName(e.Report.AuthorId),
                    FinalizedAtUtc = e.Report.FinalizedAtUtc,
                    UpdatedAtUtc = e.Report.UpdatedAtUtc
                }
                : null;

            var history = e.StatusHistory
                .OrderBy(h => h.ChangedAtUtc)
                .ThenBy(h => h.Id)
                .Select(h => new ExamStatusHistoryResponseDto
                {
                    Status = h.Status,
                    ChangedAtUtc = h.ChangedAtUtc,
                    ChangedByName = isPatient ? string.Empty : ResolveName(h.ChangedByUserId),
                    Note = isPatient ? null : h.Note
                })
                .ToList();

            return new ExamResponseDto
            {
                Id = e.Id,
                PatientId = e.PatientId,
                PatientName = e.Patient?.FullName ?? string.Empty,
                RequestedById = isPatient ? null : e.RequestedById,
                RequestedByName = isPatient ? string.Empty : ResolveName(e.RequestedById),
                AssignedRadiologistId = e.AssignedRadiologistId,
                AssignedRadiologistName = e.AssignedRadiologist?.FullName,
                Modality = e.Modality,
                BodyPart = e.BodyPart,
                ClinicalIndication = e.ClinicalIndication,
                Priority = e.Priority,
                SourceAppointmentId = e.SourceAppointmentId,
                SourceAppointment = e.SourceAppointment is null
                    ? null
                    : new SourceAppointmentResponseDto
                    {
                        AppointmentDateUtc = e.SourceAppointment.StartUtc,
                        DoctorName = e.SourceAppointment.Doctor?.FullName ?? string.Empty
                    },
                Status = e.Status,
                RequestedAtUtc = e.RequestedAtUtc,
                ScheduledAtUtc = e.ScheduledAtUtc,
                Report = visibleReport,
                StatusHistory = history
            };
        }).ToList();
    }

    private static DateTime? NormalizeUtc(DateTime? value)
    {
        if (!value.HasValue)
            return null;

        return value.Value.Kind switch
        {
            DateTimeKind.Utc => value.Value,
            DateTimeKind.Local => value.Value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value.Value, DateTimeKind.Utc)
        };
    }
}
