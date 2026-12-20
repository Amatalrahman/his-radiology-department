using Domain.Enums;
using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.DTOs.ResponseDto.ContactMessage
{
    public class ContactMessageResponseDto
    {
        public Guid Id { get; set; }
        public string FullName { get; set; } = null!;
        public string Email { get; set; } = null!;
        public string Subject { get; set; } = null!;
        public string Message { get; set; } = null!;
        public DateTime CreatedAtUtc { get; set; }
        public ContactMessageStatus Status { get; set; }
        public string? AdminResponse { get; set; }
    }
}
