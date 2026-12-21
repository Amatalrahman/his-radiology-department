import { Component, computed, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { EXAM_STATUSES, ExamStatus, MODALITIES, Modality, PRIORITIES, Priority } from '../../core/exams/exam.models';
import { MODALITY_LABEL } from '../../core/exams/exam.rules';
import { ExamsService } from '../../core/exams/exams.service';
import { humanize } from '../../core/format';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Pager } from '../../shared/pager/pager';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { pagedList } from '../../shared/paged-list';

@Component({
  selector: 'app-exam-list',
  imports: [ReactiveFormsModule, RouterLink, CairoDatePipe, Pager, StatusBadge],
  templateUrl: './exam-list.html',
})
export class ExamList {
  private readonly api = inject(ExamsService);
  protected readonly auth = inject(AuthService);

  protected readonly statuses = EXAM_STATUSES;
  protected readonly modalities = MODALITIES;
  protected readonly priorities = PRIORITIES;
  protected readonly humanize = humanize;
  protected readonly modalityLabel = MODALITY_LABEL;
  protected readonly canRequest = computed(() => this.auth.can('exams.request'));

  protected readonly list = pagedList((q) => this.api.list(q), {
    page: 1, pageSize: 10, status: '' as ExamStatus | '', modality: '' as Modality | '', priority: '' as Priority | '', search: '',
  });
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly status = new FormControl<ExamStatus | ''>('', { nonNullable: true });
  protected readonly modality = new FormControl<Modality | ''>('', { nonNullable: true });
  protected readonly priority = new FormControl<Priority | ''>('', { nonNullable: true });

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed()).subscribe((v) => this.list.set({ search: v.trim() }));
    this.status.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ status: v }));
    this.modality.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ modality: v }));
    this.priority.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ priority: v }));
  }

  /** Quick stage chips above the table (same control as the Status dropdown). */
  protected pick(s: ExamStatus | '') { this.status.setValue(s); }
}
