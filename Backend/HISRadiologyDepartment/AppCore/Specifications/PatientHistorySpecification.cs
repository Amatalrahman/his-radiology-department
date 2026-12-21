using Domain.Patients;
using Domain.Specifications;

namespace AppCore.Specifications;

public class PatientHistorySpecification : BaseSpecification<PatientMedicalHistoryEntry>
{
    public PatientHistorySpecification(Guid patientId) : base(e => e.PatientId == patientId)
    {
        AddOrderByDescending(e => e.EntryDate);
    }
}