import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Doctor } from '../models';

/** Public, read-only. GET /api/doctors and GET /api/doctors/{id}. */
@Injectable()
export abstract class DoctorsService {
  abstract list(): Observable<Doctor[]>;
  abstract get(id: string): Observable<Doctor>;
}
