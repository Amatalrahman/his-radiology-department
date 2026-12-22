using AppCore.Common;
using AppCore.Options;
using Domain.Appointments;

namespace AppCore.Services;

public sealed class AppointmentTime
{
    public TimeZoneInfo Zone { get; }
    public int DurationMinutes { get; }

    public AppointmentTime(AppointmentOptions options)
    {
        if (options.SlotDurationMinutes is < 1 or > 1440)
            throw new ArgumentOutOfRangeException(nameof(options.SlotDurationMinutes));
        DurationMinutes = options.SlotDurationMinutes;
        Zone = TimeZoneInfo.FindSystemTimeZoneById(options.TimeZoneId);
    }

    public DateOnly LocalDate(DateTime utc) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Zone));

    /// First instant of a clinic day. Cairo's spring clock change skips midnight, so step to the first valid time.
    public DateTime DayStartUtc(DateOnly day)
    {
        var local = day.ToDateTime(TimeOnly.MinValue);
        while (Zone.IsInvalidTime(local)) local = local.AddMinutes(15);
        return TimeZoneInfo.ConvertTimeToUtc(local, Zone);
    }

    public void ValidateDuration(int minutes)
    {
        if (minutes != DurationMinutes)
            throw new ValidationException("durationMinutes", $"Appointments must be {DurationMinutes} minutes long.");
    }

    public bool FitsHours(DateTime startUtc, DateTime endUtc, IEnumerable<DoctorWorkingHours> hours)
    {
        if (endUtc <= startUtc || endUtc - startUtc != TimeSpan.FromMinutes(DurationMinutes)) return false;
        var start = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(startUtc, DateTimeKind.Utc), Zone);
        var end = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(endUtc, DateTimeKind.Utc), Zone);
        if (start.Date != end.Date || end - start != TimeSpan.FromMinutes(DurationMinutes)
            || Zone.IsAmbiguousTime(start) || Zone.IsAmbiguousTime(end)) return false;
        return hours.Any(h => h.DayOfWeek == start.DayOfWeek
            && start.TimeOfDay >= h.StartLocal.ToTimeSpan()
            && end.TimeOfDay <= h.EndLocal.ToTimeSpan()
            && (start.TimeOfDay - h.StartLocal.ToTimeSpan()).Ticks % TimeSpan.FromMinutes(DurationMinutes).Ticks == 0);
    }

    public IEnumerable<(DateTime StartUtc, DateTime EndUtc)> GenerateSlots(
        DateTime fromUtc, DateTime toUtc, IReadOnlyList<DoctorWorkingHours> hours)
    {
        var firstDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(fromUtc, Zone));
        var lastDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(toUtc, Zone));
        for (var day = firstDay; day <= lastDay; day = day.AddDays(1))
        {
            foreach (var window in hours.Where(h => h.DayOfWeek == day.DayOfWeek).OrderBy(h => h.StartLocal))
            {
                var close = day.ToDateTime(window.EndLocal);
                for (var local = day.ToDateTime(window.StartLocal); local.AddMinutes(DurationMinutes) <= close; local = local.AddMinutes(DurationMinutes))
                {
                    var localEnd = local.AddMinutes(DurationMinutes);
                    // Nonexistent or repeated wall times are deliberately not offered as bookable slots.
                    if (Zone.IsInvalidTime(local) || Zone.IsInvalidTime(localEnd)
                        || Zone.IsAmbiguousTime(local) || Zone.IsAmbiguousTime(localEnd)) continue;
                    var start = TimeZoneInfo.ConvertTimeToUtc(local, Zone);
                    var end = TimeZoneInfo.ConvertTimeToUtc(localEnd, Zone);
                    if (start >= fromUtc && end <= toUtc && end - start == TimeSpan.FromMinutes(DurationMinutes))
                        yield return (start, end);
                }
            }
            if (day == DateOnly.MaxValue) yield break;
        }
    }
}
