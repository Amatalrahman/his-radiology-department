namespace Domain.Enums;

public enum AppointmentStatus { Scheduled, Confirmed, CheckedIn, Completed, Cancelled, NoShow }

public enum CalendarSyncStatus { NotSynced, Pending, Synced, Failed }

public enum CalendarSyncAction { Created, Updated, Removed }
