using Domain.Doctors;

namespace Domain.Appointments;

public class DoctorWorkingHours : BaseEntity
{
    public Guid DoctorId { get; set; }
    public DayOfWeek DayOfWeek { get; set; }
    public TimeOnly StartLocal { get; set; }
    public TimeOnly EndLocal { get; set; }
    public Doctor Doctor { get; set; } = null!;
}

public class DoctorTimeOff : BaseEntity
{
    public Guid DoctorId { get; set; }
    public DateTime StartUtc { get; set; }
    public DateTime EndUtc { get; set; }
    public string? Reason { get; set; }
    public Doctor Doctor { get; set; } = null!;
}
