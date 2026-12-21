import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { Appointment } from '../../core/appointments/appointment.models';
import { Exam } from '../../core/exams/exam.models';
import { MODALITY_LABEL } from '../../core/exams/exam.rules';
import { ExamsService } from '../../core/exams/exams.service';
import { errorMessage } from '../../core/http-errors';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { StatusBadge } from '../../shared/status-badge/status-badge';

/** Latest appointments of one patient (read-only list with links). */
@Component({
  selector: 'app-patient-appointments-panel',
  imports: [RouterLink, CairoDatePipe, StatusBadge],
  template: `
    <section class="card">
      <div class="card-head"><h2>Appointments</h2><a routerLink="/appointments" class="link-btn">All appointments</a></div>
      @if (error()) { <div class="error-banner" role="alert">{{ error() }}</div> }
      @else if (items() === null) { <p class="muted">Loading…</p> }
      @else if (items()!.length === 0) { <p class="muted">No appointments.</p> }
      @else {
        <div class="table-wrap"><table>
          <thead><tr><th>When (Cairo)</th><th>Doctor</th><th>Reason</th><th>Status</th></tr></thead>
          <tbody>
            @for (a of items(); track a.id) {
              <tr><td><a [routerLink]="['/appointments', a.id]">{{ a.startUtc | cairoDate: 'datetime' }}</a></td>
                <td>{{ a.doctorName }}</td><td>{{ a.reason }}</td><td><app-status-badge [value]="a.status" /></td></tr>
            }
          </tbody>
        </table></div>
      }
    </section>
  `,
})
export class PatientAppointmentsPanel {
  private readonly api = inject(AppointmentsService);
  readonly patientId = input.required<string>();
  protected readonly items = signal<Appointment[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      this.items.set(null);
      this.error.set(null);
      const sub = this.api.list({ page: 1, pageSize: 20, patientId: this.patientId() }).subscribe({
        next: (r) => this.items.set([...r.items].sort((a, b) => b.startUtc.localeCompare(a.startUtc))),
        error: (e) => this.error.set(errorMessage(e, 'Could not load appointments.')),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}

/** Latest imaging exams of one patient. */
@Component({
  selector: 'app-patient-exams-panel',
  imports: [RouterLink, CairoDatePipe, StatusBadge],
  template: `
    <section class="card">
      <div class="card-head"><h2>Imaging exams</h2><a routerLink="/exams" class="link-btn">All exams</a></div>
      @if (error()) { <div class="error-banner" role="alert">{{ error() }}</div> }
      @else if (items() === null) { <p class="muted">Loading…</p> }
      @else if (items()!.length === 0) { <p class="muted">No imaging exams.</p> }
      @else {
        <div class="table-wrap"><table>
          <thead><tr><th>Requested (Cairo)</th><th>Exam</th><th>Stage</th></tr></thead>
          <tbody>
            @for (e of items(); track e.id) {
              <tr><td><a [routerLink]="['/exams', e.id]">{{ e.requestedAtUtc | cairoDate: 'datetime' }}</a></td>
                <td>{{ modality[e.modality] }} · {{ e.bodyPart }}</td><td><app-status-badge [value]="e.status" /></td></tr>
            }
          </tbody>
        </table></div>
      }
    </section>
  `,
})
export class PatientExamsPanel {
  private readonly api = inject(ExamsService);
  readonly patientId = input.required<string>();
  protected readonly modality = MODALITY_LABEL;
  protected readonly items = signal<Exam[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      this.items.set(null);
      this.error.set(null);
      const sub = this.api.list({ page: 1, pageSize: 20, patientId: this.patientId() }).subscribe({
        next: (r) => this.items.set(r.items),
        error: (e) => this.error.set(errorMessage(e, 'Could not load exams.')),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
