import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { APPOINTMENT_STATUSES, AppointmentStatus } from '../../core/appointments/appointment.models';
import { appointmentScope } from '../../core/appointments/appointment-scope';
import { AuthService } from '../../core/auth/auth.service';
import { modes } from '../../core/modes';
import { groupDoctors } from '../../core/doctors/doctor-kind';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { humanize } from '../../core/format';
import { Doctor } from '../../core/models';
import { addDays, cairoDayStartUtc, cairoToday } from '../../core/time';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Pager } from '../../shared/pager/pager';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { pagedList } from '../../shared/paged-list';

type Range = 'upcoming' | 'today' | 'week' | 'past' | 'all';

@Component({
  selector: 'app-appointment-list',
  imports: [ReactiveFormsModule, RouterLink, CairoDatePipe, Pager, StatusBadge],
  templateUrl: './appointment-list.html',
})
export class AppointmentList {
  private readonly api = inject(AppointmentsService);
  private readonly doctorsApi = inject(DoctorsService);
  protected readonly auth = inject(AuthService);

  protected readonly statuses = APPOINTMENT_STATUSES;
  protected readonly humanize = humanize;
  protected readonly canBook = computed(() => this.auth.can('appointments.book'));
  protected readonly canManageSchedules = computed(() => modes.appointments === 'http' && this.auth.can('appointments.manage'));
  /** Doctors and patients are locked to their own identity: no doctor picker, the filter is always theirs. */
  protected readonly scope = computed(() => appointmentScope(this.auth.user()));
  protected readonly doctors = signal<Doctor[]>([]);
  protected readonly doctorGroups = computed(() => groupDoctors(this.doctors()));

  protected readonly range = new FormControl<Range>('upcoming', { nonNullable: true });
  protected readonly status = new FormControl<AppointmentStatus | ''>('', { nonNullable: true });
  protected readonly doctor = new FormControl('', { nonNullable: true });

  protected readonly list = pagedList((q) => this.api.list(q), {
    page: 1, pageSize: 10, status: '' as AppointmentStatus | '',
    doctorId: appointmentScope(this.auth.user()).doctorId ?? '', patientId: appointmentScope(this.auth.user()).patientId ?? '',
    ...this.bounds('upcoming'),
  });

  constructor() {
    if (!this.scope().locked) this.doctorsApi.list().subscribe({ next: (d) => this.doctors.set(d), error: () => this.doctors.set([]) });
    this.range.valueChanges.pipe(takeUntilDestroyed()).subscribe((r) => this.list.set(this.bounds(r)));
    this.status.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ status: v }));
    this.doctor.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ doctorId: v }));
  }

  /** Date windows are Cairo days converted to UTC instants. */
  private bounds(r: Range): { from?: string; to?: string } {
    const today = cairoToday();
    const start = cairoDayStartUtc;
    switch (r) {
      case 'today': return { from: start(today), to: start(addDays(today, 1)) };
      case 'week': return { from: start(today), to: start(addDays(today, 7)) };
      case 'upcoming': return { from: start(today), to: undefined };
      case 'past': return { from: undefined, to: start(today) };
      default: return { from: undefined, to: undefined };
    }
  }
}
