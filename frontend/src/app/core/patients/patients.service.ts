import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import type { PatientContactInput } from './patient-wire';
import { PagedResult, Patient, PatientInput, PatientQuery } from '../models';

/**
 * Patient API contract. Roles are enforced by the backend:
 *  - Live backend contract: Administrator and Staff; delete is not implemented.
 *  - Mock mode retains the original planned role matrix.
 */
@Injectable()
export abstract class PatientsService {
  abstract list(q: PatientQuery): Observable<PagedResult<Patient>>;
  abstract getMine(): Observable<Patient>;
  abstract get(id: string): Observable<Patient>;
  abstract create(input: PatientInput): Observable<Patient>;
  abstract update(id: string, input: PatientInput): Observable<Patient>;
  /** Patient self-service: Phone and Address of the caller's OWN record only. */
  abstract updateOwnContact(id: string, contact: PatientContactInput): Observable<Patient>;
  abstract delete(id: string): Observable<void>;
}
