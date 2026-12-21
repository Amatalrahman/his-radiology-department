using AppCore.DTOs.RequestDto.RadiologyScans;
using Domain.Patients;
using Domain.Radiology_Scans;
using Domain.Specifications;
using System.Linq.Expressions;

public class ScanSpecification : BaseSpecification<RadiologyScans>
{
    public ScanSpecification(ScanSearchDto filters)
        : base(s =>
            (!filters.Id.HasValue || s.Id == filters.Id.Value) &&

            (!filters.PatientId.HasValue || s.PatientId == filters.PatientId.Value) &&

            (!filters.Modality.HasValue || s.Modality == filters.Modality.Value) &&

            (!filters.UploadedByUserId.HasValue ||
             s.UploadedByUserId == filters.UploadedByUserId.Value) &&

            (!filters.UploadedAtFrom.HasValue ||
             s.UploadedAtUtc >= filters.UploadedAtFrom.Value) &&

            (!filters.UploadedAtTo.HasValue ||
             s.UploadedAtUtc <= filters.UploadedAtTo.Value) &&

            (!filters.ApplicationUserId.HasValue || s.Patient.ApplicationUserId == filters.ApplicationUserId.Value)

        )
    {
        AddOrderByDescending(s => s.UploadedAtUtc);
        ApplyPaging(
            filters.Page,filters.PageSize
        );
    }
}