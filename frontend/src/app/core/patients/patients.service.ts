import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PagedResult, Patient, PatientInput, PatientQuery } from '../models';

/**
 * Patient API contract. Roles are enforced by the backend:
 *  - list / get:        Administrator, Staff, Radiologist, ReferringPhysician (a Patient may get only their own record)
 *  - create/update/delete: Administrator, Staff
 */
@Injectable()
export abstract class PatientsService {
  abstract list(q: PatientQuery): Observable<PagedResult<Patient>>;
  abstract get(id: string): Observable<Patient>;
  abstract create(input: PatientInput): Observable<Patient>;
  abstract update(id: string, input: PatientInput): Observable<Patient>;
  abstract delete(id: string): Observable<void>;
}
