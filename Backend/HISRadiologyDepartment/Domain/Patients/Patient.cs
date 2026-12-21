using Domain.Enums;
using Domain.Identity;
using Domain.Radiology_Scans;

namespace Domain.Patients
{
    public class Patient : BaseEntity
    {
        public string FullName { get; set; } = string.Empty;
        public DateOnly DateOfBirth { get; set; }
        public Gender Gender { get; set; }
        public string? Email { get; set; }
        public string PhoneNumber { get; set; } = string.Empty;
        public string? Address { get; set; }
        public string? PhotoStorageKey { get; set; }
        public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAtUtc { get; set; }
        public Guid? ApplicationUserId { get; set; }
        public Guid? CreatedByUserId { get; set; }
        public ICollection<RadiologyScans> Scans { get; set; } = new List<RadiologyScans>();
    }
}
