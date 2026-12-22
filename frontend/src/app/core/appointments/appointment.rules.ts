import { Appointment, AppointmentStatus } from './appointment.models';

export const DURATIONS = [30] as const;
export const DEFAULT_DURATION = 30;

export const canReschedule = (s: AppointmentStatus) => s === 'Scheduled' || s === 'Confirmed';
export const canCancel = (s: AppointmentStatus) => s === 'Scheduled' || s === 'Confirmed';
export const isActive = (s: AppointmentStatus) => s !== 'Cancelled' && s !== 'NoShow';
/** A No-show can be undone by Administrator/Staff (`appointments.reopen`): it goes back to Scheduled, with a required note. */
export const canReopen = (s: AppointmentStatus) => s === 'NoShow';
export const MIN_NOTE = 3;

/** Status moves offered as buttons (cancelling has its own dialog because it needs a reason). */
export function nextStatuses(s: AppointmentStatus): AppointmentStatus[] {
  switch (s) {
    case 'Scheduled': return ['Confirmed', 'CheckedIn', 'NoShow'];
    case 'Confirmed': return ['CheckedIn', 'NoShow'];
    case 'CheckedIn': return ['Completed'];
    default: return [];
  }
}

/** UI timing follows the service rules; the API rechecks every action. */
export function canMoveAppointment(a: Pick<Appointment, 'status' | 'startUtc'>, now = Date.now()): boolean {
  return canReschedule(a.status) && Date.parse(a.startUtc) > now;
}

export function availableStatusMoves(a: Pick<Appointment, 'status' | 'startUtc' | 'endUtc'>, now = Date.now()): AppointmentStatus[] {
  return nextStatuses(a.status).filter(s =>
    s === 'CheckedIn' ? Date.parse(a.startUtc) <= now : s === 'NoShow' ? Date.parse(a.endUtc) <= now : true);
}

export const STATUS_ACTION_LABEL: Partial<Record<AppointmentStatus, string>> = {
  Confirmed: 'Confirm', CheckedIn: 'Check in', Completed: 'Mark completed', NoShow: 'Mark no-show', Scheduled: 'Reopen as scheduled',
};

/** Half-open interval overlap: [aStart, aEnd) vs [bStart, bEnd). */
export const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

export const durationOf = (a: Pick<Appointment, 'startUtc' | 'endUtc'>) =>
  Math.round((new Date(a.endUtc).getTime() - new Date(a.startUtc).getTime()) / 60000);
