using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Text;

namespace AppCore.DTOs.RequestDto
{
    public class PagedRequest : IValidatableObject
    {
        [Range(1, int.MaxValue)]
        public int PageNumber { get; set; } = 1;

        [Range(1, 100)]
        public int PageSize { get; set; } = 10;

        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (PageNumber >= 1 && PageSize >= 1 &&
                ((long)PageNumber - 1) * PageSize > int.MaxValue)
            {
                yield return new ValidationResult(
                    "The requested page exceeds the supported pagination range.",
                    new[] { nameof(PageNumber) });
            }
        }
    }
}
