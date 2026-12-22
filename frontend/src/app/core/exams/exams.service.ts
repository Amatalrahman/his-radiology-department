import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PagedResult } from '../models';
import { Exam, ExamCreate, ExamPrice, ExamQuery, ExamReportInput, ExamStatus } from './exam.models';

/**
 * Radiology exams (/api/exams). Scoped by caller: Patient = own, Radiologist = assigned or unassigned,
 * ReferringPhysician = ones they requested, Administrator and Staff = all.
 */
@Injectable()
export abstract class ExamsService {
  abstract list(q: ExamQuery): Observable<PagedResult<Exam>>;
  abstract get(id: string): Observable<Exam>;
  /** GET /exams/prices: estimated price per modality. */
  abstract prices(): Observable<ExamPrice[]>;
  abstract create(input: ExamCreate): Observable<Exam>;
  /** POST /exams/{id}/status: forward-only; 409 for an illegal move, 403 for the wrong role. */
  abstract advance(id: string, status: ExamStatus, note: string | null): Observable<Exam>;
  /** PUT /exams/{id}/report: save a draft report (status must be AwaitingReview). */
  abstract saveReport(id: string, input: ExamReportInput): Observable<Exam>;
}
