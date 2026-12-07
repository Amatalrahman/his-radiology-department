
using Domain.Enums;

namespace AppCore.DTOs.RequestDto.Patient
{
    public class PatientSearchDto : PagedRequest
    {
        public Guid? Id { get; set; }
        public string? FullName { get; set; }
        public DateOnly? DateOfBirth { get; set; }
        public Gender? Gender { get; set; }
        public string? Email { get; set; }
        public string? PhoneNumber { get; set; }
        public string? Address { get; set; }
        public Guid? ApplicationUserId { get; set; }
        public Guid? CreatedByUserId { get; set; }
        public DateTime? CreatedAtFrom { get; set; }
        public DateTime? CreatedAtTo { get; set; }
    }
}
