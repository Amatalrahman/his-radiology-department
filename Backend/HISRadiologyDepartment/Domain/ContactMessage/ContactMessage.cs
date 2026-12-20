using Domain.Enums;
using System;
using System.Collections.Generic;
using System.Text;

namespace Domain.Contact_Message
{
    public class ContactMessage:BaseEntity
    {
        public string FullName { get; set; } = null!;
        public string Email { get; set; } = null!;
        public string Subject { get; set; } = null!;
        public string Message { get; set; } = null!;

        public DateTime CreatedAtUtc { get; set; }

        public ContactMessageStatus Status { get; set; }

        public string? AdminResponse { get; set; }
        public Guid? RespondedByUserId { get; set; }
        public DateTime? RespondedAtUtc { get; set; }
    }
}
