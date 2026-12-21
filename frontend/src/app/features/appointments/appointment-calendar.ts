import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { Appointment } from '../../core/appointments/appointment.models';
import { appointmentScope } from '../../core/appointments/appointment-scope';
import { AuthService } from '../../core/auth/auth.service';
import { groupDoctors } from '../../core/doctors/doctor-kind';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { errorMessage } from '../../core/http-errors';
import { Doctor } from '../../core/models';
import { addDays, cairoDateKey, cairoLocalToUtc, cairoTimeKey, cairoToday, formatDateKey, weekStart } from '../../core/time';

interface Day { key: string; label: string; today: boolean; items: Appointment[]; }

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

  constructor() {
    if (!this.scope.locked) this.doctorsApi.list().subscribe({ next: (d) => this.doctors.set(d), error: () => undefined });
    effect((onCleanup) => {
      const from = cairoLocalToUtc(this.start(), '00:00');
      const to = cairoLocalToUtc(addDays(this.start(), 7), '00:00');
      const doctorId = this.scope.doctorId ?? this.doctorId();
      const patientId = this.scope.patientId ?? '';
      this.loading.set(true);
      this.error.set(null);
      const sub = this.api.list({ page: 1, pageSize: 200, from, to, doctorId, patientId }).subscribe({
        next: (r) => { this.items.set(r.items); this.loading.set(false); },
        error: (e) => { this.error.set(errorMessage(e, 'Could not load the calendar.')); this.loading.set(false); },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected shift(weeks: number) { this.start.update((s) => addDays(s, weeks * 7)); }
  protected thisWeek() { this.start.set(weekStart(cairoToday())); }
  protected setDoctor(e: Event) { this.doctorId.set((e.target as HTMLSelectElement).value); }
}
