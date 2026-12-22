import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Doctor, DoctorInput } from '../models';
import { DoctorsService } from './doctors.service';

@Injectable()
export class HttpDoctorsService extends DoctorsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/doctors`;

  list(): Observable<Doctor[]> {
    return this.http.get<Doctor[]>(this.url).pipe(map(rows => rows.map(normalizeDoctor)));
  }

  get(id: string): Observable<Doctor> {
    return this.http.get<Doctor>(`${this.url}/${encodeURIComponent(id)}`).pipe(map(normalizeDoctor));
  }

  create(input: DoctorInput): Observable<Doctor> {
    if (input.photo || input.removePhoto) return unsupportedPhoto();
    return this.http.post<Doctor>(this.url, doctorBody(input)).pipe(map(normalizeDoctor));
  }

  update(id: string, input: DoctorInput): Observable<Doctor> {
    if (input.photo || input.removePhoto) return unsupportedPhoto();
    return this.http.put<Doctor>(`${this.url}/${encodeURIComponent(id)}`, doctorBody(input)).pipe(map(normalizeDoctor));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`).pipe(map(() => undefined));
  }
}

function doctorBody(input: DoctorInput) {
  return { fullName: input.fullName, specialty: input.specialty, bio: input.bio,
    yearsOfExperience: input.yearsOfExperience, email: input.email, role: input.role };
}

function normalizeDoctor(doctor: Doctor): Doctor { return { ...doctor, photoUrl: doctor.photoUrl ?? null }; }
function unsupportedPhoto(): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status: 400, error: { title: 'Doctor photo updates are not available.' } }));
}
