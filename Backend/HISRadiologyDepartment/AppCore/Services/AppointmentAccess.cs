using AppCore.Common;
using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using Domain.Appointments;
using Domain.Constants;
using Domain.Doctors;
using Domain.Patients;

namespace AppCore.Services;

public sealed class AppointmentAccess(IUnitOfWork unitOfWork)
{
    public static bool IsStaff(AppointmentCallerContext caller) => caller.Role is Roles.Administrator or Roles.Staff;

    public static void RequireStaff(AppointmentCallerContext caller)
    {
        if (!IsStaff(caller)) throw new ForbiddenException("Only administrators and staff can perform this action.");
    }

    public static void RequireKnownRole(AppointmentCallerContext caller)
    {
        if (!Roles.All.Contains(caller.Role)) throw new ForbiddenException();
    }

    public async Task EnsurePatientAsync(Guid patientId, AppointmentCallerContext caller)
    {
        if (IsStaff(caller)) return;
        if (caller.Role != Roles.Patient
            || !await unitOfWork.Repository<Patient>().AnyAsync(p => p.Id == patientId && p.ApplicationUserId == caller.UserId))
            throw new ForbiddenException("You can only manage your own appointments.");
    }

    public async Task EnsureVisibleAsync(Appointment appointment, AppointmentCallerContext caller)
    {
        RequireKnownRole(caller);
        if (IsStaff(caller)) return;
        if (caller.Role == Roles.Patient)
        {
            await EnsurePatientAsync(appointment.PatientId, caller);
            return;
        }
        if (caller.Role is Roles.Radiologist or Roles.ReferringPhysician
            && await unitOfWork.Repository<Doctor>().AnyAsync(d => d.Id == appointment.DoctorId && d.ApplicationUserId == caller.UserId))
            return;
        throw new ForbiddenException("You do not have access to this appointment.");
    }
}
