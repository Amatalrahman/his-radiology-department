import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DashboardStats } from '../../core/dashboard/dashboard.models';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import { MODALITY_LABEL } from '../../core/exams/exam.rules';
import { Modality } from '../../core/exams/exam.models';
import { humanize } from '../../core/format';
import { errorMessage } from '../../core/http-errors';
import { addDays, cairoLocalToUtc, cairoToday } from '../../core/time';
import { Bar, BarChart } from '../../shared/bar-chart/bar-chart';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';

type Window = 'all' | '30' | '90' | '365';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Administrator overview: headline numbers and charts (GET /dashboard/stats). */
@Component({
  selector: 'app-dashboard',
  imports: [ReactiveFormsModule, RouterLink, BarChart, CairoDatePipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  private readonly api = inject(DashboardService);

  protected readonly window = new FormControl<Window>('all', { nonNullable: true });
  protected readonly stats = signal<DashboardStats | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly visits = computed<Bar[]>(() => (this.stats()?.completedVisitsByMonth ?? []).map((m) => ({ label: MONTHS[+m.key.slice(5, 7) - 1], value: m.count })));
  protected readonly apptStatus = computed<Bar[]>(() => (this.stats()?.appointmentsByStatus ?? []).map((s) => ({ label: humanize(s.key), value: s.count })));
  protected readonly examStatus = computed<Bar[]>(() => (this.stats()?.examsByStatus ?? []).map((s) => ({ label: humanize(s.key).split(' ')[0], value: s.count })));
  protected readonly modality = computed<Bar[]>(() => (this.stats()?.examsByModality ?? []).map((s) => ({ label: MODALITY_LABEL[s.key as Modality] ?? s.key, value: s.count })));

  constructor() {
    this.load();
    this.window.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }

  protected load() {
    this.loading.set(true);
    this.error.set(null);
    const w = this.window.value;
    const today = cairoToday();
    const from = w === 'all' ? undefined : cairoLocalToUtc(addDays(today, -Number(w)), '00:00');
    this.api.stats({ from }).subscribe({
      next: (s) => { this.stats.set(s); this.loading.set(false); },
      error: (e) => { this.error.set(errorMessage(e, 'Could not load the dashboard.')); this.loading.set(false); },
    });
  }
}
