using Microsoft.AspNetCore.Http;
using System.ComponentModel.DataAnnotations;

namespace AppCore.DTOs.RequestDto.Patient;

public sealed class UpdatePatientPhotoDto
{
    [Required]
    public IFormFile? Photo { get; set; }
}
