using Domain.Enums;
using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.DTOs.RequestDto.RadiologyScans
{
    public class ScanSearchDto:PagedRequest
    {
        public Guid? Id { get; set; }

        public Guid? PatientId { get; set; }

        public Guid? ApplicationUserId { get; set; }
        public Modality? Modality { get; set; }

        public string? FileName { get; set; }

        public Guid? UploadedByUserId { get; set; }

        public DateTime? UploadedAtFrom { get; set; }

        public DateTime? UploadedAtTo { get; set; }
    }
}
