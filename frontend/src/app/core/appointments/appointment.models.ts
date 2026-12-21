export const APPOINTMENT_STATUSES = ['Scheduled', 'Confirmed', 'CheckedIn', 'Completed', 'Cancelled', 'NoShow'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export type CalendarSyncStatus = 'NotSynced' | 'Pending' | 'Synced' | 'Failed';

/**
 * One-way sync of an appointment to the assigned doctor's Google Calendar
 * (booking creates the event, rescheduling updates it, cancelling removes it).
 */
export interface CalendarSync {
  status: CalendarSyncStatus;
  provider: 'GoogleCalendar';
  eventId: string | null;
  eventUrl: string | null;
  lastAction: 'Created' | 'Updated' | 'Removed' | null;
  lastSyncedAtUtc: string | null;
  error: string | null;
}

/** One entry of an appointment's status trail (who, when, why). Optional on the wire until M2 returns it. */
export interface AppointmentStatusChange {
  status: AppointmentStatus;
  changedAtUtc: string;
  changedByName: string;
  note: string | null;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  startUtc: string;
  endUtc: string;
  status: AppointmentStatus;
  reason: string;
  notes: string | null;
  cancellationReason: string | null;
  calendarSync: CalendarSync;
  createdByName: string | null;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  statusHistory?: AppointmentStatusChange[];
}

export interface AppointmentQuery {
  page: number;
  pageSize: number;
  /** UTC ISO instants (inclusive start, exclusive end). */
  from?: string;
  to?: string;
  doctorId?: string;
  patientId?: string;
  status?: AppointmentStatus | '';
}

export interface AppointmentCreate {
  patientId: string;
  doctorId: string;
  startUtc: string;
  durationMinutes: number;
  reason: string;
  notes: string | null;
}

export interface AppointmentReschedule {
  startUtc: string;
  durationMinutes: number;
}

export interface Slot {
  startUtc: string;
  endUtc: string;
  available: boolean;
}

export interface SlotQuery {
  doctorId: string;
  fromUtc: string;
  toUtc: string;
  durationMinutes: number;
  /** When rescheduling, the appointment being moved must not block its own slot. */
  ignoreAppointmentId?: string;
}
