export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export type Weekday = typeof WEEKDAYS[number];
export interface WorkingHoursInput { dayOfWeek: Weekday; startLocal: string; endLocal: string }
export interface WorkingHours extends WorkingHoursInput { id: string }
export interface DoctorSchedule { timeZoneId: string; slotDurationMinutes: number; hours: WorkingHours[] }
export interface DoctorTimeOff { id: string; startUtc: string; endUtc: string; reason: string | null }
export interface TimeOffInput { startUtc: string; endUtc: string; reason: string | null }
export interface GoogleCalendarConnection { enabled: boolean; connected: boolean; requiresReconnection: boolean }
