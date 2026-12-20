using Domain.Enums;
using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.DTOs.ResponseDto.RadiologyScans
{
    public class ScanResponseDto
    {
        public Guid Id { get; set; }

        public Guid PatientId { get; set; }

        public Modality? Modality { get; set; }
        public string? StudyInstanceUID { get; set; } = null!;

        public string? SeriesInstanceUID { get; set; } = null!;


        public DateTime UploadedAtUtc { get; set; }

        public Guid UploadedByUserId { get; set; }
        public string? DownloadUrl { get; set; }
    }
}
