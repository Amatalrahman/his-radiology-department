import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Doctor, DoctorInput } from '../models';

/**
 * Doctor API contract.
 *  - list / get: public (`role` is included only when the caller is an Administrator)
 *  - create / update / delete: Administrator only
 */
@Injectable()
export abstract class DoctorsService {
  abstract list(): Observable<Doctor[]>;
  abstract get(id: string): Observable<Doctor>;
  abstract create(input: DoctorInput): Observable<Doctor>;
  abstract update(id: string, input: DoctorInput): Observable<Doctor>;
  abstract delete(id: string): Observable<void>;
}
