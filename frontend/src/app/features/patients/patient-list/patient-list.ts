import { features } from '../../../core/features';
import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { PagedResult, Patient, PatientQuery, PatientSort } from '../../../core/models';
import { conflictAwareMessage, errorMessage } from '../../../core/http-errors';
import { NoticeService } from '../../../core/notice.service';
import { PatientsService } from '../../../core/patients/patients.service';
import { PatientAccess } from '../../../core/patients/patient-access.service';
import { ConfirmDialog } from '../../../shared/confirm-dialog/confirm-dialog';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';

@Component({
  selector: 'app-patient-list',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, PatientAvatar, ConfirmDialog],
  templateUrl: './patient-list.html',
  styleUrl: './patient-list.css',
})
export class PatientList {
  protected readonly features = features;
  private readonly api = inject(PatientsService);
  private readonly access = inject(PatientAccess);
  protected readonly auth = inject(AuthService);
  private readonly notices = inject(NoticeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly result = signal<PagedResult<Patient> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly toDelete = signal<Patient | null>(null);
  protected readonly deleting = signal(false);

  private readonly query = signal<PatientQuery>({ page: 1, pageSize: 10, search: '', sort: 'newest' });
  protected readonly sortCtrl = new FormControl<PatientSort>('newest', { nonNullable: true });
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
          this.access.list(q).pipe(
            catchError((err) => {
              // 401 / 403 are already handled globally (sign-out / toast)
              this.error.set(
                err?.status === 403 ? 'You do not have access to patient records.' : errorMessage(err, 'Could not load patients. Try again.'),
              );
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
        page: Math.min(214748365, Math.max(1, Math.floor(Number(p.get('page')) || 1))),
        pageSize: 10,
        search: p.get('search') ?? '',
        sort: (['newest', 'oldest', 'name'] as const).find((s) => s === p.get('sort')) ?? 'newest',
      };
      this.query.set(q);
      this.searchCtrl.setValue(q.search ?? '', { emitEvent: false });
      this.sortCtrl.setValue(q.sort ?? 'newest', { emitEvent: false });
      this.request$.next(q);
    });

    this.sortCtrl.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(sort => this.navigate({ sort: sort === 'newest' ? null : sort, page: null }));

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
    if (!features.patientDelete || !this.auth.canManagePatients()) return;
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
        this.notices.show(`${p.fullName} was deleted.`);

        const q = this.query();
        const wasLastRowOnPage = this.result()?.items.length === 1 && q.page > 1;
        if (wasLastRowOnPage) this.goToPage(q.page - 1);
        else this.request$.next(q); // reload the table
      },
      error: err => {
        this.deleting.set(false);
        this.toDelete.set(null);
        // 401 / 403 are already handled globally (sign-out / toast)
        if (err?.status !== 401 && err?.status !== 403) {
          this.error.set(conflictAwareMessage(
            err,
            'Could not delete the patient.',
            'This patient cannot be deleted because they still have linked appointments or exams. Cancel or remove those first.',
          ));
        }
      },
    });
  }
}
