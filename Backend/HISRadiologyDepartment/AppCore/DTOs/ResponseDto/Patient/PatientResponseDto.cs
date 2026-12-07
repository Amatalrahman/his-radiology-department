using Domain.Enums;
using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.DTOs.ResponseDto.Patient
{
    public class PatientResponseDto
    {
        public Guid Id { get; set; }

        public string FullName { get; set; } = string.Empty;
        public DateOnly DateOfBirth { get; set; }
        public Gender Gender { get; set; }

        public string? Email { get; set; }
        public string PhoneNumber { get; set; } = string.Empty;
        public string? Address { get; set; }
        public string? PhotoStorageKey { get; set; }

        public DateTime CreatedAtUtc { get; set; }
        public DateTime? UpdatedAtUtc { get; set; }
    }
}
