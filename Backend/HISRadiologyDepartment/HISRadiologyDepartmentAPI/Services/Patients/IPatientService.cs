using HISRadiologyDepartmentAPI.Contracts.Patients;

namespace HISRadiologyDepartmentAPI.Services.Patients;

public interface IPatientService
{
    Task<PatientResponse> CreateAsync(
        CreatePatientRequest request,
        CancellationToken cancellationToken);
}
