using AppCore.Common;
using Domain.Enums;

namespace AppCore.Services;

public static class AppointmentWorkflowRules
{
    public static bool CanMoveTime(AppointmentStatus status) => status is AppointmentStatus.Scheduled or AppointmentStatus.Confirmed;

    public static bool CanTransition(AppointmentStatus current, AppointmentStatus target) => current switch
    {
        AppointmentStatus.Scheduled => target is AppointmentStatus.Confirmed or AppointmentStatus.CheckedIn or AppointmentStatus.NoShow,
        AppointmentStatus.Confirmed => target is AppointmentStatus.CheckedIn or AppointmentStatus.NoShow,
        AppointmentStatus.CheckedIn => target == AppointmentStatus.Completed,
        AppointmentStatus.NoShow => target == AppointmentStatus.Scheduled,
        _ => false
    };

    public static string RequiredText(string? value, string field, int maximum, int minimum = 1)
    {
        var text = value?.Trim();
        if (string.IsNullOrEmpty(text) || text.Length < minimum || text.Length > maximum)
            throw new ValidationException(field, $"Provide {minimum} to {maximum} characters.");
        return text;
    }

    public static string? OptionalText(string? value, string field, int maximum)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return RequiredText(value, field, maximum);
    }
}
