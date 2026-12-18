namespace Domain.Doctors
{
    public class Doctor : BaseEntity
    {
        public string FullName { get; set; } = string.Empty;
        public string Specialty { get; set; } = string.Empty;
        public string Bio { get; set; } = string.Empty;
        public int YearsOfExperience { get; set; }
        public string? Email { get; set; }
        public string? PhotoStorageKey { get; set; }   // M4's file storage fills this later
        public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAtUtc { get; set; }
        public Guid? ApplicationUserId { get; set; }   // link to the Identity user (other DB)
    }
}