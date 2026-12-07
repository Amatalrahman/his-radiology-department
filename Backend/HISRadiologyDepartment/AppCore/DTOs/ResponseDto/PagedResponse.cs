using System;
using System.Collections.Generic;
using System.Text;

namespace AppCore.DTOs.ResponseDto
{
    public class PagedResponse<T>
    {
        public IEnumerable<T> Items { get; set; } = [];

        public int PageNumber { get; set; }

        public int PageSize { get; set; }

        public int TotalCount { get; set; }
    }
}
