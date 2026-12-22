import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EMPTY, expand, reduce } from 'rxjs';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { Appointment } from '../../core/appointments/appointment.models';
import { appointmentScope } from '../../core/appointments/appointment-scope';
import { AuthService } from '../../core/auth/auth.service';
import { groupDoctors } from '../../core/doctors/doctor-kind';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { humanize } from '../../core/format';
import { errorMessage } from '../../core/http-errors';
import { Doctor } from '../../core/models';
import { addDays, cairoDateKey, cairoDayStartUtc, cairoTimeKey, cairoToday, formatDateKey, weekStart } from '../../core/time';

interface Day { key: string; label: string; today: boolean; items: Appointment[]; }

/** Presentation only: where an appointment sits in the time grid (rows are 30 minutes). */
interface GridEvent { a: Appointment; top: number; height: number; left: number; width: number; range: string; }
interface GridDay { key: string; weekday: string; date: string; today: boolean; events: GridEvent[]; }

const ROW = 60; // px per 30-minute row — keep in step with --row in the CSS
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const clock = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const STATUS_ICON: Record<string, string> = { Scheduled: '◷', Confirmed: '●', CheckedIn: '◐', InProgress: '◐', Completed: '✓', Cancelled: '✕', NoShow: '✕' };

/** Sunday-first week grid in Cairo time; each day lists its appointments in order. */
@Component({
  selector: 'app-appointment-calendar',
  imports: [RouterLink],
  templateUrl: './appointment-calendar.html',
  styleUrl: './appointment-calendar.css',
})
export class AppointmentCalendar {
  private readonly api = inject(AppointmentsService);
  private readonly doctorsApi = inject(DoctorsService);
  protected readonly auth = inject(AuthService);
  /** Doctors and patients see only their own calendar (no doctor picker). */
  protected readonly scope = appointmentScope(this.auth.user());

  protected readonly start = signal(weekStart(cairoToday()));
  protected readonly doctorId = signal('');
  protected readonly doctors = signal<Doctor[]>([]);
  protected readonly doctorGroups = computed(() => groupDoctors(this.doctors()));
  protected readonly items = signal<Appointment[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly formatTime = cairoTimeKey;

  protected readonly rangeLabel = computed(() =>
    `${formatDateKey(this.start(), { day: 'numeric', month: 'short' })} – ${formatDateKey(addDays(this.start(), 6), { day: 'numeric', month: 'short', year: 'numeric' })}`);

  protected readonly days = computed<Day[]>(() => {
    const today = cairoToday();
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDays(this.start(), i);
      return {
        key, today: key === today, label: formatDateKey(key),
        items: this.items().filter((a) => cairoDateKey(a.startUtc) === key).sort((a, b) => a.startUtc.localeCompare(b.startUtc)),
      };
    });
  });

  protected readonly statusLabel = humanize;
  protected readonly statusIcon = (s: string) => STATUS_ICON[s] ?? '●';

  /** Time-grid layout of the same `items()`: visible hours widen to fit early or late appointments. */
  protected readonly grid = computed(() => {
    const items = this.items();
    const mins = items.map((a) => [toMin(cairoTimeKey(a.startUtc)), toMin(cairoTimeKey(a.endUtc))] as const);
    const first = Math.min(540, ...mins.map(([s]) => Math.floor(s / 60) * 60));
    const last = Math.max(900, ...mins.map(([, e]) => Math.ceil(e / 30) * 30));
    const rows = Array.from({ length: (last - first) / 30 + 1 }, (_, i) => clock(first + i * 30));
    const today = cairoToday();
    const days: GridDay[] = Array.from({ length: 7 }, (_, i) => {
      const key = addDays(this.start(), i);
      const list = items.filter((a) => cairoDateKey(a.startUtc) === key).sort((a, b) => a.startUtc.localeCompare(b.startUtc));
      const placed = list.map((a) => {
        const s = toMin(cairoTimeKey(a.startUtc)), e = Math.max(toMin(cairoTimeKey(a.endUtc)), s + 30);
        return { a, s, e, lane: 0, lanes: 1 };
      });
      placed.forEach((p, i2) => {
        const used = new Set(placed.slice(0, i2).filter((q) => q.e > p.s).map((q) => q.lane));
        while (used.has(p.lane)) p.lane++;
      });
      placed.forEach((p) => {
        const group = placed.filter((q) => q.s < p.e && q.e > p.s);
        p.lanes = Math.max(...group.map((q) => q.lane)) + 1;
      });
      const events = placed.map((p) => ({
        a: p.a, top: ((p.s - first) / 30) * ROW + (ROW / 2), height: Math.max(((p.e - p.s) / 30) * ROW, ROW) - 4,
        left: (p.lane / p.lanes) * 100, width: 100 / p.lanes,
        range: `${cairoTimeKey(p.a.startUtc)}–${cairoTimeKey(p.a.endUtc)}`,
      }));
      return { key, today: key === today, weekday: formatDateKey(key, { weekday: 'short' }).toUpperCase(), date: formatDateKey(key, { day: '2-digit', month: 'short' }).toUpperCase(), events };
    });
    return { rows, days, height: rows.length * ROW };
  });

  constructor() {
    if (!this.scope.locked) this.doctorsApi.list().subscribe({ next: (d) => this.doctors.set(d), error: () => undefined });
    effect((onCleanup) => {
      const from = cairoDayStartUtc(this.start());
      const to = cairoDayStartUtc(addDays(this.start(), 7));
      const doctorId = this.scope.doctorId ?? this.doctorId();
      const patientId = this.scope.patientId ?? '';
      this.loading.set(true);
      this.error.set(null);
      const query = { pageSize: 100, from, to, doctorId, patientId };
      const sub = this.api.list({ ...query, page: 1 }).pipe(
        expand(page => page.page < page.totalPages ? this.api.list({ ...query, page: page.page + 1 }) : EMPTY),
        reduce((items, page) => [...items, ...page.items], [] as Appointment[]),
      ).subscribe({
        next: (items) => { this.items.set(items); this.loading.set(false); },
        error: (e) => { this.error.set(errorMessage(e, 'Could not load the calendar.')); this.loading.set(false); },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected shift(weeks: number) { this.start.update((s) => addDays(s, weeks * 7)); }
  protected thisWeek() { this.start.set(weekStart(cairoToday())); }
  protected setDoctor(e: Event) { this.doctorId.set((e.target as HTMLSelectElement).value); }
}
