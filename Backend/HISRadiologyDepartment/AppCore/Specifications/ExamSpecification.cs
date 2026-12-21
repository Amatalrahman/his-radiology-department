using AppCore.DTOs.RequestDto.Exam;
using Domain.Constants;
using Domain.Enums;
using Domain.Exams;
using Domain.Specifications;

namespace AppCore.Specifications;

public class ExamSpecification : BaseSpecification<RadiologyExam>
{
    public ExamSpecification(Guid id)
        : base(e => e.Id == id)
    {
        AddIncludes();
    }

    public ExamSpecification(
        ExamSearchDto filters,
        string callerRole,
        Guid callerUserId,
        Guid? callerDoctorId,
        Guid? callerPatientId)
    {
        var term = filters.Search?.Trim().ToLowerInvariant();
        var isAdminOrStaff = callerRole is Roles.Administrator or Roles.Staff;
        var isRadiologist = callerRole == Roles.Radiologist;
        var isReferring = callerRole == Roles.ReferringPhysician;
        var isPatient = callerRole == Roles.Patient;

        AddCriteria(e =>
            // Role-based data scoping (applied directly in the database query)
            (
                isAdminOrStaff
                || (isRadiologist
                    && callerDoctorId.HasValue
                    && e.Status != ExamStatus.Pending
                    && e.Status != ExamStatus.Cancelled
                    && (e.AssignedRadiologistId == null || e.AssignedRadiologistId == callerDoctorId.Value))
                || (isReferring && e.RequestedById == callerUserId)
                || (isPatient
                    && callerPatientId.HasValue
                    && e.PatientId == callerPatientId.Value
                    && e.Status == ExamStatus.ReportFinalized
                    && e.Report != null
                    && e.Report.FinalizedAtUtc != null)
            )
            && (!filters.PatientId.HasValue || e.PatientId == filters.PatientId.Value)
            && (!filters.Status.HasValue || e.Status == filters.Status.Value)
            && (!filters.Modality.HasValue || e.Modality == filters.Modality.Value)
            && (!filters.Priority.HasValue || e.Priority == filters.Priority.Value)
            && (!filters.AssignedRadiologistId.HasValue || e.AssignedRadiologistId == filters.AssignedRadiologistId.Value)
            && (string.IsNullOrEmpty(term)
                || e.Patient.FullName.ToLower().Contains(term)
                || e.BodyPart.ToLower().Contains(term)
                || e.ClinicalIndication.ToLower().Contains(term))
        );

        AddIncludes();

        switch (filters.Sort?.Trim().ToLowerInvariant())
        {
            case "oldest":
                AddOrderBy(e => e.RequestedAtUtc);
                break;
            case "scheduled":
                AddOrderBy(e => e.ScheduledAtUtc ?? e.RequestedAtUtc);
                break;
            default:
                AddOrderByDescending(e => e.RequestedAtUtc);
                break;
        }

        ApplyPaging(filters.Page, filters.PageSize);
    }

    private void AddIncludes()
    {
        AddInclude(e => e.Patient);
        AddInclude(e => e.SourceAppointment!);
        AddInclude(e => e.SourceAppointment!.Doctor);
        AddInclude(e => e.AssignedRadiologist!);
        AddInclude(e => e.Report!);
        AddInclude(e => e.StatusHistory);
    }
}
