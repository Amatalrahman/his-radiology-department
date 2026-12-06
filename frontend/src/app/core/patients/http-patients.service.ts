import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResult, Patient, PatientInput, PatientQuery } from '../models';
import { PatientsService } from './patients.service';

@Injectable()
export class HttpPatientsService extends PatientsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/patients`;

  list(q: PatientQuery): Observable<PagedResult<Patient>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.search?.trim()) params = params.set('search', q.search.trim());
    return this.http.get<PagedResult<Patient>>(this.url, { params });
  }

  get(id: string): Observable<Patient> {
    return this.http.get<Patient>(`${this.url}/${encodeURIComponent(id)}`);
  }

  create(input: PatientInput): Observable<Patient> {
    return this.http.post<Patient>(this.url, toFormData(input));
  }

  update(id: string, input: PatientInput): Observable<Patient> {
    return this.http.put<Patient>(`${this.url}/${encodeURIComponent(id)}`, toFormData(input));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`).pipe(map(() => undefined));
  }
}

/** multipart/form-data, as the contract requires for create and update. */
function toFormData(input: PatientInput): FormData {
  const fd = new FormData();
  fd.append('fullName', input.fullName);
  fd.append('dateOfBirth', input.dateOfBirth);
  fd.append('gender', input.gender);
  fd.append('phone', input.phone);
  if (input.email) fd.append('email', input.email);
  if (input.address) fd.append('address', input.address);
  if (input.photo) fd.append('photo', input.photo, input.photo.name);
  else if (input.removePhoto) fd.append('removePhoto', 'true');
  return fd;
}
