import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay, switchMap } from 'rxjs';
import { AppointmentsService } from '../appointments/appointments.service';
import { AuthService } from '../auth/auth.service';
import { hasCapability } from '../capabilities';
import { ExamsService } from '../exams/exams.service';
import { features } from '../features';
import { PagedResult, Patient, PatientQuery } from '../models';
import { devBypass } from '../modes';
import { canOpenPatient, linkedPatientIds, patientScope, ScopeUser } from '../patient-scope';
import { paginate } from '../paging';
import { PatientsService } from './patients.service';

const PAGE = 100;
const MAX_PAGES = 20;
/** New bookings and requests show up in the pickers within this time (or at once after `refresh()`). */
const TTL_MS = 15_000;

/**
 * Who may see which patients, in one place. The patient list and picker call `list()`, the patient route
 * guard calls `canOpen()`.
 *  all    → straight to the API.
 *  self   → the user's own record.
 *  linked → ids from the user's own (API-scoped) appointments and exams, each patient fetched by id, then
 *           filtered / sorted / paged here. So the backend only has to allow `GET /patients/{id}` for linked
 *           patients; it does not need to scope the patient list for doctors.
 * Client-side scoping only decides what the UI offers. It never replaces server-side authorization: the API must
 * still answer 403/404 for any patient, exam, file or study outside the caller's scope.
 * `devBypass.unscopedPatientAccess` restores the old behaviour for doctors (dev only; never in production).
 */
@Injectable({ providedIn: 'root' })
export class PatientAccess {
  private readonly auth = inject(AuthService);
  private readonly patients = inject(PatientsService);
  private readonly appointments = inject(AppointmentsService);
  private readonly exams = inject(ExamsService);

  private cache: { key: string; at: number; ids$: Observable<Set<string>> } | null = null;

  scope() { return patientScope(this.auth.role()); }

  /** Doctors are scoped unless the dev bypass is on. */
  private bypassed() { return devBypass.unscopedPatientAccess && this.scope() === 'linked'; }

  private user(): ScopeUser | null { return this.auth.user() as ScopeUser | null; }

  /** Linked patient ids for the current user. Cached per user; `refresh()` after booking or requesting. */
  linkedIds(): Observable<Set<string>> {
    const u = this.user();
    if (!u) return of(new Set<string>());
    if (!this.cache || this.cache.key !== u.id || Date.now() - this.cache.at > TTL_MS) {
      const ids$ = forkJoin({
        // Radiologists have no appointment book (`appointments.view`), so their links come from exams alone.
        appointments: features.appointments && hasCapability(u.role, 'appointments.view') ? this.allPages((page) => this.appointments.list({ page, pageSize: PAGE })) : of([]),
        exams: features.exams ? this.allPages((page) => this.exams.list({ page, pageSize: PAGE })) : of([]),
      }).pipe(map(({ appointments, exams }) => linkedPatientIds(u, appointments, exams)), shareReplay(1));
      this.cache = { key: u.id, at: Date.now(), ids$ };
    }
    return this.cache.ids$;
  }

  refresh() { this.cache = null; }

  canOpen(patientId: string): Observable<boolean> {
    const u = this.user();
    if (!u) return of(false);
    if (this.bypassed()) return of(true);
    return this.scope() === 'linked' ? this.linkedIds().pipe(map((ids) => canOpenPatient(u, patientId, ids))) : of(canOpenPatient(u, patientId, null));
  }

  list(q: PatientQuery): Observable<PagedResult<Patient>> {
    const scope = this.scope();
    if (scope === 'all' || this.bypassed()) return this.patients.list(q);
    const u = this.user();
    if (scope === 'self' && u?.patientId) return this.patients.get(u.patientId).pipe(map((p) => this.page([p], q)));
    if (scope !== 'linked') return of(this.page([], q));
    return this.linkedIds().pipe(
      switchMap((ids) => (ids.size ? forkJoin([...ids].slice(0, PAGE).map((id) => this.patients.get(id).pipe(catchError(() => of(null))))) : of([]))),
      map((rows) => this.page(rows.filter((p): p is Patient => !!p), q)),
    );
  }

  private page(all: Patient[], q: PatientQuery): PagedResult<Patient> {
    const term = q.search?.trim().toLowerCase();
    const rows = (term ? all.filter((p) => p.fullName.toLowerCase().includes(term) || p.phone.includes(term)) : [...all]);
    const time = (p: Patient) => (p.createdAt ? Date.parse(p.createdAt) : 0);
    rows.sort(q.sort === 'name' ? (a, b) => a.fullName.localeCompare(b.fullName)
      : q.sort === 'oldest' ? (a, b) => time(a) - time(b) : (a, b) => time(b) - time(a));
    return paginate(rows, q.page, q.pageSize);
  }

  private allPages<T>(fetch: (page: number) => Observable<PagedResult<T>>): Observable<T[]> {
    const step = (page: number, acc: T[]): Observable<T[]> =>
      fetch(page).pipe(switchMap((r) => {
        const all = [...acc, ...r.items];
        return page < r.totalPages && page < MAX_PAGES ? step(page + 1, all) : of(all);
      }));
    return step(1, []);
  }
}
