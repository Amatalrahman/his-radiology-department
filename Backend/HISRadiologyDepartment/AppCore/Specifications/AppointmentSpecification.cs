using System.Linq.Expressions;
using AppCore.DTOs.RequestDto.Appointment;
using Domain.Appointments;
using Domain.Constants;
using Domain.Specifications;

namespace AppCore.Specifications;

public sealed class AppointmentSpecification : BaseSpecification<Appointment>
{
    public AppointmentSpecification(Guid id) : base(a => a.Id == id) => IncludeDetails();

    public AppointmentSpecification(AppointmentSearchRequest query, string role, Guid userId)
    {
        var staff = role is Roles.Administrator or Roles.Staff;
        var patient = role == Roles.Patient;
        var doctor = role is Roles.ReferringPhysician or Roles.Radiologist;
        var from = query.From?.UtcDateTime;
        var to = query.To?.UtcDateTime;
        AddCriteria(a => (staff
                || (patient && a.Patient.ApplicationUserId == userId)
                || (doctor && a.Doctor.ApplicationUserId == userId))
            && (!from.HasValue || a.StartUtc >= from.Value)
            && (!to.HasValue || a.StartUtc < to.Value)
            && (!query.PatientId.HasValue || a.PatientId == query.PatientId.Value)
            && (!query.DoctorId.HasValue || a.DoctorId == query.DoctorId.Value)
            && (!query.Status.HasValue || a.Status == query.Status.Value));
        IncludeDetails();
        AddOrderBy(a => a.StartUtc);
        AddThenBy(a => a.Id);
        ApplyPaging(query.Page, query.PageSize);
    }

    private void IncludeDetails()
    {
        AddInclude(a => a.Patient);
        AddInclude(a => a.Doctor);
        AddInclude(a => a.CalendarSync!);
        AddInclude(a => a.StatusHistory);
    }
}

public sealed class SchedulingSpecification<T>(Expression<Func<T, bool>> predicate) : BaseSpecification<T>(predicate);
