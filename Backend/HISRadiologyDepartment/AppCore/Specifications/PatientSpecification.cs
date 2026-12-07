using AppCore.DTOs.RequestDto.Patient;
using Domain.Patients;
using Domain.Specifications;

namespace AppCore.Specifications
{
    public class PatientSpecification : BaseSpecification<Patient>
    {
        public PatientSpecification(PatientSearchDto dto)
        {
            var fullName = dto.FullName?.Trim();
            var email = dto.Email?.Trim();
            var phoneNumber = dto.PhoneNumber?.Trim();
            var address = dto.Address?.Trim();

            AddCriteria(p =>

                (!dto.Id.HasValue ||
                 p.Id == dto.Id.Value)

                &&

                (string.IsNullOrEmpty(fullName) ||
                 p.FullName.Contains(fullName))

                &&

                (!dto.DateOfBirth.HasValue ||
                 p.DateOfBirth == dto.DateOfBirth.Value)

                &&

                (!dto.Gender.HasValue ||
                 p.Gender == dto.Gender.Value)

                &&

                (string.IsNullOrEmpty(email) ||
                 (p.Email != null && p.Email.Contains(email)))

                &&

                (string.IsNullOrEmpty(phoneNumber) ||
                 p.PhoneNumber.Contains(phoneNumber))

                &&

                (string.IsNullOrEmpty(address) ||
                 (p.Address != null && p.Address.Contains(address)))

                &&

                (!dto.ApplicationUserId.HasValue ||
                 p.ApplicationUserId == dto.ApplicationUserId.Value)

                &&

                (!dto.CreatedByUserId.HasValue ||
                 p.CreatedByUserId == dto.CreatedByUserId.Value)

                &&

                (!dto.CreatedAtFrom.HasValue ||
                 p.CreatedAtUtc >= dto.CreatedAtFrom.Value)

                &&

                (!dto.CreatedAtTo.HasValue ||
                 p.CreatedAtUtc <= dto.CreatedAtTo.Value)
            );
        }
    }
}