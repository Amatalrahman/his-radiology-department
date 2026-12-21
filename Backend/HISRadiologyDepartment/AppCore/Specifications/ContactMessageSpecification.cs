using AppCore.DTOs.RequestDto.ContactMessage;
using AppCore.DTOs.RequestDto.ContactMessages;
using Domain.Contact_Message;
using Domain.Specifications;

namespace AppCore.Specifications
{
    public class ContactMessageSpecification : BaseSpecification<ContactMessage>
    {
        public ContactMessageSpecification(ContactMessageSearchDto dto)
        {
            var fullName = dto.FullName?.Trim();
            var email = dto.Email?.Trim();
            var subject = dto.Subject?.Trim();
            var message = dto.Message?.Trim();

            AddCriteria(c =>

                (!dto.Id.HasValue || c.Id == dto.Id.Value)

                &&

                (string.IsNullOrEmpty(fullName) || c.FullName.Contains(fullName))

                &&

                (string.IsNullOrEmpty(email) || c.Email.Contains(email))

                &&

                (string.IsNullOrEmpty(subject) || c.Subject.Contains(subject))

                &&

                (string.IsNullOrEmpty(message) || c.Message.Contains(message))

                &&

                (!dto.Status.HasValue || c.Status == dto.Status.Value)

                &&

                (!dto.RespondedByUserId.HasValue || c.RespondedByUserId == dto.RespondedByUserId.Value)

                &&

                (!dto.CreatedAtFrom.HasValue || c.CreatedAtUtc >= dto.CreatedAtFrom.Value)

                &&

                (!dto.CreatedAtTo.HasValue || c.CreatedAtUtc <= dto.CreatedAtTo.Value)

                &&

                (!dto.RespondedAtFrom.HasValue || c.RespondedAtUtc >= dto.RespondedAtFrom.Value)

                &&

                (!dto.RespondedAtTo.HasValue || c.RespondedAtUtc <= dto.RespondedAtTo.Value)
            );

            AddOrderByDescending(c => c.CreatedAtUtc);
            ApplyPaging(dto.Page, dto.PageSize);
        }
    }
}