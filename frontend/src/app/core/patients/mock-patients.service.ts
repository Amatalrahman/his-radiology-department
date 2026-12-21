import { Injectable, inject } from '@angular/core';
import { Observable, from, switchMap } from 'rxjs';
import { ApiErrorHandler } from '../api-error.handler';
import { AuthService } from '../auth/auth.service';
import { mockPatientStore as store } from '../mock/mock-patient-store';
import { apiError, fileToThumbnail, mockLinks, respond } from '../mock/mock-utils';
import { PagedResult, Patient, PatientInput, PatientQuery } from '../models';
import { PatientContactInput } from './patient-wire';
import { PatientsService } from './patients.service';

@Injectable()
export class MockPatientsService extends PatientsService {
  private readonly auth = inject(AuthService);
  private readonly errors = inject(ApiErrorHandler);

  list(q: PatientQuery): Observable<PagedResult<Patient>> {
    return this.run(() => {
      this.requireView();
      const term = (q.search ?? '').trim().toLowerCase();
      const matched = term
        ? store.all().filter((p) => [p.fullName, p.phone].some((v) => v.toLowerCase().includes(term)))
        : store.all();
      const sort = q.sort ?? 'newest';
      const filtered = [...matched].sort((a, b) =>
        sort === 'name' ? a.fullName.localeCompare(b.fullName)
          : sort === 'oldest' ? (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
            : (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
      const start = (q.page - 1) * q.pageSize;
      return {
        items: filtered.slice(start, start + q.pageSize).map((p) => ({ ...p })),
        page: q.page,
        pageSize: q.pageSize,
        totalCount: filtered.length,
        totalPages: Math.ceil(filtered.length / q.pageSize),
      };
    });
  }

  get(id: string): Observable<Patient> {
    return this.run(() => {
      // a Patient account may read only its own record
      if (!this.auth.canViewPatients() && this.auth.user()?.patientId !== id) this.requireView();
      return { ...this.find(id) };
    });
  }

  create(input: PatientInput): Observable<Patient> {
    return this.runAsync(async () => {
      this.requireManage();
      const photoUrl = input.photo ? await fileToThumbnail(input.photo) : null;
      return { ...store.add(input, photoUrl) };
    });
  }

  update(id: string, input: PatientInput): Observable<Patient> {
    return this.runAsync(async () => {
      this.requireManage();
      this.find(id);
      let photoUrl: string | null | undefined;
      if (input.photo) photoUrl = await fileToThumbnail(input.photo);
      else if (input.removePhoto) photoUrl = null;
      return { ...store.update(id, input, photoUrl)! };
    });
  }

  updateOwnContact(id: string, c: PatientContactInput): Observable<Patient> {
    return this.run(() => {
      this.requireSignedIn();
      const u = this.auth.user()!;
      if (!this.auth.can('patients.editOwnContact') || u.patientId !== id) throw apiError(403, 'Forbidden');
      const errors: Record<string, string[]> = {};
      const digits = c.phone.replace(/\D/g, '').length;
      if (!/^\+?[\d\s-]+$/.test(c.phone.trim()) || digits < 7 || digits > 15) errors['phoneNumber'] = ['Enter a valid phone number (7–15 digits).'];
      if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) errors['email'] = ['Enter a valid email address.'];
      if ((c.address ?? '').length > 500) errors['address'] = ['Address must be 500 characters or fewer.'];
      if (Object.keys(errors).length) throw apiError(400, 'One or more validation errors occurred.', errors);
      const p = this.find(id);
      // keep every other field exactly as stored: only the three contact fields are written
      return { ...store.update(id, { fullName: p.fullName, dateOfBirth: p.dateOfBirth, gender: p.gender, phone: c.phone.trim(), email: c.email?.trim() || null, address: c.address?.trim() || null, photo: null }, undefined)! };
    });
  }

  delete(id: string): Observable<void> {
    return this.run(() => {
      this.requireManage();
      this.find(id);
      const blocking = mockLinks.blocking(id);
      if (blocking) throw apiError(409, `This patient cannot be deleted: ${blocking} still reference them.`);
      store.remove(id);
    });
  }

  // ---- helpers ----

  private find(id: string): Patient {
    const p = store.find(id);
    if (!p) throw apiError(404, 'Patient not found.');
    return p;
  }

  private requireView() {
    this.requireSignedIn();
    if (!this.auth.canViewPatients()) throw apiError(403, 'Forbidden');
  }

  private requireManage() {
    this.requireSignedIn();
    if (!this.auth.canManagePatients()) throw apiError(403, 'Forbidden');
  }

  private requireSignedIn() {
    if (!this.auth.isLoggedIn()) throw apiError(401, 'Unauthorized');
  }

  /** Delay, run, and route 401/403 through the same handler the HTTP interceptor uses. */
  private run<T>(fn: () => T): Observable<T> {
    return this.report(respond(fn));
  }

  private runAsync<T>(fn: () => Promise<T>): Observable<T> {
    return this.report(respond(() => null).pipe(switchMap(() => from(fn()))));
  }

  private report<T>(source: Observable<T>): Observable<T> {
    return new Observable<T>((sub) =>
      source.subscribe({
        next: (v) => sub.next(v),
        complete: () => sub.complete(),
        error: (e) => {
          if (e?.status) this.errors.handle(e.status);
          sub.error(e);
        },
      }),
    );
  }
}
