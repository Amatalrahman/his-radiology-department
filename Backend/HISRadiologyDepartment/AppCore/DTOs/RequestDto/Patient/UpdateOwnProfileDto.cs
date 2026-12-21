using System.ComponentModel.DataAnnotations;

namespace AppCore.DTOs.RequestDto.Patient;

/// What a patient may change about themselves. Omitted/null = no change.
public class UpdateOwnProfileDto
{
    [Phone, StringLength(20)]
    public string? PhoneNumber { get; set; }

    [StringLength(500)]
    public string? Address { get; set; }
}