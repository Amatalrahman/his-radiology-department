import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Doctor, DoctorInput } from '../models';
import { DoctorsService } from './doctors.service';

@Injectable()
export class HttpDoctorsService extends DoctorsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/doctors`;

  list(): Observable<Doctor[]> {
    return this.http.get<Doctor[]>(this.url);
  }

  get(id: string): Observable<Doctor> {
    return this.http.get<Doctor>(`${this.url}/${encodeURIComponent(id)}`);
  }

  create(input: DoctorInput): Observable<Doctor> {
    return this.http.post<Doctor>(this.url, toFormData(input));
  }

  update(id: string, input: DoctorInput): Observable<Doctor> {
    return this.http.put<Doctor>(`${this.url}/${encodeURIComponent(id)}`, toFormData(input));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`).pipe(map(() => undefined));
  }
}

/** multipart/form-data, same convention as patients. */
function toFormData(input: DoctorInput): FormData {
  const fd = new FormData();
  fd.append('fullName', input.fullName);
  fd.append('specialty', input.specialty);
  fd.append('bio', input.bio);
  fd.append('yearsOfExperience', String(input.yearsOfExperience));
  fd.append('email', input.email);
  fd.append('role', input.role);
  if (input.photo) fd.append('photo', input.photo, input.photo.name);
  else if (input.removePhoto) fd.append('removePhoto', 'true');
  return fd;
}
