import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { DoctorSchedulingService } from '../../core/appointments/doctor-scheduling.service';
import { DoctorSchedule as Schedule, DoctorTimeOff, WEEKDAYS, Weekday, WorkingHoursInput } from '../../core/appointments/scheduling.models';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { isBookableDoctor } from '../../core/doctors/doctor-kind';
import { errorMessage, fieldErrors } from '../../core/http-errors';
import { Doctor } from '../../core/models';
import { modes } from '../../core/modes';
import { cairoDateTimeInputToUtc } from '../../core/time';
import { NoticeService } from '../../core/notice.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';

function workingWindow(value?: WorkingHoursInput) {
  return new FormGroup({
    dayOfWeek: new FormControl<Weekday>(value?.dayOfWeek ?? 'Monday', { nonNullable: true, validators: [Validators.required] }),
    startLocal: new FormControl(value?.startLocal.slice(0, 5) ?? '09:00', { nonNullable: true, validators: [Validators.required] }),
    endLocal: new FormControl(value?.endLocal.slice(0, 5) ?? '17:00', { nonNullable: true, validators: [Validators.required] }),
  });
}

@Component({
  selector: 'app-doctor-schedule',
  imports: [ReactiveFormsModule, RouterLink, CairoDatePipe],
  templateUrl: './doctor-schedule.html',
  styleUrl: './doctor-schedule.css',
})
export class DoctorSchedule {
  private readonly api = inject(DoctorSchedulingService);
  private readonly doctorsApi = inject(DoctorsService);
  private readonly notices = inject(NoticeService);
  protected readonly live = modes.appointments === 'http';
  protected readonly weekdays = WEEKDAYS;
  protected readonly doctors = signal<Doctor[]>([]);
  protected readonly doctorId = signal('');
  protected readonly reload = signal(0);
  protected readonly schedule = signal<Schedule | null>(null);
  protected readonly timeOff = signal<DoctorTimeOff[]>([]);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly hasHours = computed(() => !!this.schedule()?.hours.length);
  protected readonly hours = new FormArray<ReturnType<typeof workingWindow>>([]);
  protected readonly hoursForm = new FormGroup({ hours: this.hours });
  protected readonly timeOffForm = new FormGroup({
    start: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    end: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
  });

  constructor() {
    if (this.live) this.doctorsApi.list().pipe(takeUntilDestroyed()).subscribe({
      next: doctors => this.doctors.set(doctors.filter(isBookableDoctor)),
      error: e => this.fail(e, 'Could not load doctors.'),
    });
    effect(onCleanup => {
      const id = this.doctorId();
      this.reload();
      this.schedule.set(null); this.timeOff.set([]); this.hours.clear(); this.error.set(null);
      if (!id || !this.live) return;
      this.loading.set(true);
      const subscription = forkJoin({ schedule: this.api.workingHours(id), timeOff: this.api.timeOff(id) }).subscribe({
        next: result => {
          this.assignSchedule(result.schedule);
          this.timeOff.set(result.timeOff.sort((a, b) => a.startUtc.localeCompare(b.startUtc)));
          this.loading.set(false);
        },
        error: e => { this.loading.set(false); this.fail(e, 'Could not load this doctor’s schedule.'); },
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  protected chooseDoctor(event: Event) { this.doctorId.set((event.target as HTMLSelectElement).value); }
  protected addWindow() { if (this.hours.length < 35) this.hours.push(workingWindow()); }
  protected removeWindow(index: number) { this.hours.removeAt(index); }

  protected saveHours() {
    if (this.hoursForm.invalid) { this.hoursForm.markAllAsTouched(); return; }
    const hours = this.hours.getRawValue();
    if (hours.some(h => h.startLocal >= h.endLocal)) { this.error.set('Each working window must end after it starts. Split overnight hours across days.'); return; }
    this.busy.set(true); this.error.set(null);
    this.api.replaceWorkingHours(this.doctorId(), hours.map(h => ({ ...h, startLocal: `${h.startLocal}:00`, endLocal: `${h.endLocal}:00` }))).subscribe({
      next: schedule => { this.assignSchedule(schedule); this.busy.set(false); this.notices.show('Working hours saved.', 'success'); },
      error: e => { this.busy.set(false); this.fail(e, 'Could not save working hours.'); },
    });
  }

  protected addTimeOff() {
    if (this.timeOffForm.invalid) { this.timeOffForm.markAllAsTouched(); return; }
    const value = this.timeOffForm.getRawValue();
    let startUtc: string, endUtc: string;
    try { startUtc = cairoDateTimeInputToUtc(value.start); endUtc = cairoDateTimeInputToUtc(value.end); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'Choose valid Cairo times.'); return; }
    if (endUtc <= startUtc || Date.parse(endUtc) <= Date.now()) { this.error.set('Time off must end after its start and in the future.'); return; }
    this.busy.set(true); this.error.set(null);
    this.api.addTimeOff(this.doctorId(), { startUtc, endUtc, reason: value.reason.trim() || null }).subscribe({
      next: entry => {
        this.timeOff.update(rows => [...rows, entry].sort((a, b) => a.startUtc.localeCompare(b.startUtc)));
        this.timeOffForm.reset(); this.busy.set(false); this.notices.show('Time off added.', 'success');
      },
      error: e => { this.busy.set(false); this.fail(e, 'Could not add time off.'); },
    });
  }

  protected removeTimeOff(id: string) {
    this.busy.set(true); this.error.set(null);
    this.api.deleteTimeOff(this.doctorId(), id).subscribe({
      next: () => { this.timeOff.update(rows => rows.filter(t => t.id !== id)); this.busy.set(false); this.notices.show('Time off removed.', 'success'); },
      error: e => { this.busy.set(false); this.fail(e, 'Could not remove time off.'); },
    });
  }

  private assignSchedule(schedule: Schedule) {
    this.schedule.set(schedule); this.hours.clear();
    for (const window of schedule.hours) this.hours.push(workingWindow(window));
  }

  private fail(error: unknown, fallback: string) {
    const messages = Object.values(fieldErrors(error)).flat();
    this.error.set(messages.length ? messages.join(' ') : errorMessage(error, fallback));
  }
}
