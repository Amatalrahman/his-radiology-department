using Domain.Enums;
using Domain.Patients;
using System;
using System.Collections.Generic;
using System.Text;

namespace Domain.Radiology_Scans
{
    public class RadiologyScans : BaseEntity
    {
        public Guid PatientId { get; set; }

        public string StorageKey { get; set; } = null!;
        public string? StudyInstanceUID { get; set; } = null!;

        public string? SeriesInstanceUID { get; set; } = null!;

        public Modality? Modality { get; set; }


        public DateTime UploadedAtUtc { get; set; } = DateTime.UtcNow;

        public Guid UploadedByUserId { get; set; }

        public Patient Patient { get; set; } = null!;
    }
}
