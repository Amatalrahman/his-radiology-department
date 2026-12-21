namespace Domain.Patients
{
    public class PatientMedicalHistoryEntry : BaseEntity
    {
        public Guid PatientId { get; set; }
        public DateOnly EntryDate { get; set; }          // when it happened, not when it was typed
        public string Title { get; set; } = string.Empty;
        public string? Notes { get; set; }
        public Guid? RecordedByUserId { get; set; }      // Identity user who wrote it (other DB)
        public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAtUtc { get; set; }
    }
}
