using System;
using System.Collections.Generic;
using System.Text;

namespace Domain
{
    public abstract class BaseEntity
    {
        public Guid Id { get; private set; } = Guid.CreateVersion7();
    }
}
