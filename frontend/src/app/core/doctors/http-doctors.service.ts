import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Doctor } from '../models';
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
}
