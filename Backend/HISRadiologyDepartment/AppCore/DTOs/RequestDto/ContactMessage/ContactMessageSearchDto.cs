using AppCore.DTOs.RequestDto;
using Domain.Enums;

namespace AppCore.DTOs.RequestDto.ContactMessages
{
    public class ContactMessageSearchDto : PagedRequest
    {
        public Guid? Id { get; set; }

        public string? FullName { get; set; }

        public string? Email { get; set; }

        public string? Subject { get; set; }

        public string? Message { get; set; }

        public ContactMessageStatus? Status { get; set; }

        public Guid? RespondedByUserId { get; set; }

        public DateTime? CreatedAtFrom { get; set; }

        public DateTime? CreatedAtTo { get; set; }

        public DateTime? RespondedAtFrom { get; set; }

        public DateTime? RespondedAtTo { get; set; }
    }
}