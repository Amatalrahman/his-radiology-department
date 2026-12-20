using Domain.Enums;
using Microsoft.AspNetCore.Http;
using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Text;

namespace AppCore.DTOs.RequestDto.RadiologyScans
{
    public class UploadScanDto
    {
        [Required]
        public Guid PatientId { get; set; }

        [Required]
        public IFormFile File { get; set; } = null!;

    }
}
