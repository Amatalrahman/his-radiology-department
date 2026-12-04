import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs';
import { PagedResult, Patient } from '../../../core/models';
import { PatientQuery, PatientService } from '../../../core/patient.service';
import { ConfirmDialog } from '../../../shared/confirm-dialog/confirm-dialog';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';

@Component({
  selector: 'app-patient-list',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, PatientAvatar, ConfirmDialog],
  templateUrl: './patient-list.html',
  styleUrl: './patient-list.css',
})
export class PatientList {
  private readonly api = inject(PatientService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly result = signal<PagedResult<Patient> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly toDelete = signal<Patient | null>(null);
  protected readonly deleting = signal(false);

  private readonly query = signal<PatientQuery>({ page: 1, pageSize: 10, search: '' });
  protected readonly searchCtrl = new FormControl('', { nonNullable: true });
  private readonly request$ = new Subject<PatientQuery>();

  constructor() {
    // 1) every request goes through one pipeline; switchMap drops stale responses
    this.request$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap(q =>
          this.api.list(q).pipe(
            catchError(() => {
              this.error.set('Could not load patients. Try again.');
              this.loading.set(false);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(res => {
        this.result.set(res);
        this.loading.set(false);
      });

    // 2) the URL is the source of truth for page / search
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(p => {
      const q: PatientQuery = {
        page: Math.max(1, Number(p.get('page')) || 1),
        pageSize: 10,
        search: p.get('search') ?? '',
      };
      this.query.set(q);
      this.searchCtrl.setValue(q.search ?? '', { emitEvent: false });
      this.request$.next(q);
    });

    // 3) typing in the search box updates the URL (debounced), back to page 1
    this.searchCtrl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(search => this.navigate({ search: search.trim() || null, page: null }));
  }

  protected goToPage(page: number) {
    this.navigate({ page: page > 1 ? page : null });
  }

  private navigate(params: Record<string, string | number | null>) {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
    });
  }

  protected askDelete(p: Patient) {
    this.toDelete.set(p);
  }

  protected cancelDelete() {
    if (!this.deleting()) this.toDelete.set(null);
  }

  protected confirmDelete() {
    const p = this.toDelete();
    if (!p) return;
    this.deleting.set(true);

    this.api.delete(p.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.toDelete.set(null);
        this.showNotice(`${p.fullName} was deleted.`);

        const q = this.query();
        const wasLastRowOnPage = this.result()?.items.length === 1 && q.page > 1;
        if (wasLastRowOnPage) this.goToPage(q.page - 1);
        else this.request$.next(q); // reload the table
      },
      error: err => {
        this.deleting.set(false);
        this.toDelete.set(null);
        this.error.set(err?.error?.title ?? 'Could not delete the patient.');
      },
    });
  }

  private showNotice(msg: string) {
    this.notice.set(msg);
    setTimeout(() => this.notice.set(null), 3000);
  }
}