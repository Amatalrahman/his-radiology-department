import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResult, Patient, PatientInput, PatientQuery } from '../models';
import { PatientsService } from './patients.service';
import { PatientWire, PatientPageWire, PatientContactInput, createForm, pageFromWire, contactPatchBody, patchBody, patientFromWire, patientListParams } from './patient-wire';

@Injectable()
export class HttpPatientsService extends PatientsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/patients`;

  list(q: PatientQuery): Observable<PagedResult<Patient>> {
    // One endpoint for paging, search and sort: GET /patients?page&pageSize&search&sort
    const params = new HttpParams({ fromObject: patientListParams(q) });
    return this.http.get<PatientPageWire>(this.url, { params }).pipe(map(p => pageFromWire(p, this.url)));
  }

  getMine(): Observable<Patient> {
    return this.http.get<PatientWire>(`${this.url}/me`).pipe(map(p => patientFromWire(p, this.url)));
  }

  get(id: string): Observable<Patient> {
    return this.http.get<PatientWire>(`${this.url}/${encodeURIComponent(id)}`)
      .pipe(map(p => patientFromWire(p, this.url)));
  }

  create(input: PatientInput): Observable<Patient> {
    return this.http.post<PatientWire>(this.url, createForm(input))
      .pipe(map(p => patientFromWire(p, this.url)));
  }

  update(id: string, input: PatientInput): Observable<Patient> {
    const url = `${this.url}/${encodeURIComponent(id)}`;
    if (input.removePhoto) return throwError(() => new HttpErrorResponse({
      status: 400, error: { title: 'Removing a saved photo is not supported.' },
    }));
    return this.http.patch<void>(url, patchBody(input)).pipe(
      switchMap(() => {
        if (!input.photo) return of(undefined);
        const fd = new FormData();
        fd.append('photo', input.photo, input.photo.name);
        return this.http.put<void>(`${url}/photo`, fd).pipe(
          catchError((cause: unknown) => {
            const err = cause instanceof HttpErrorResponse ? cause : null;
            return throwError(() => new HttpErrorResponse({
              status: err?.status ?? 0, url: err?.url ?? url,
              error: { ...err?.error, title: 'Patient details were saved, but the photo upload failed. Retry the photo.' },
            }));
          }),
        );
      }),
      switchMap(() => this.get(id)),
    );
  }

  /** Patient self-service uses PATCH /patients/me; only phone and address are editable. */
  updateOwnContact(id: string, contact: PatientContactInput): Observable<Patient> {
    const url = `${this.url}/me`;
    return this.http.patch<void>(url, contactPatchBody(contact)).pipe(switchMap(() => this.getMine()));
  }

  /** DELETE /patients/{id}. 204 on success; 409 when appointments/exams still reference the patient. */
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`);
  }
}
