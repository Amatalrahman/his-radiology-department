using System;
using System.Collections.Generic;
using System.Text;
using System.ComponentModel.DataAnnotations;

namespace AppCore.DTOs.RequestDto.ContactMessage
{
    public class CreateContactMessageDto
    {
        [Required, MaxLength(200)]
        public string FullName { get; set; } = null!;
        [Required, EmailAddress, MaxLength(256)]
        public string Email { get; set; } = null!;
        [Required, MaxLength(200)]
        public string Subject { get; set; } = null!;
        [Required, StringLength(2000, MinimumLength = 10)]
        public string Message { get; set; } = null!;
    }
}
