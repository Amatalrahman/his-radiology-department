import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ExamsService } from '../exams/exams.service';
import { PatientAccess } from '../patients/patient-access.service';
import { DicomInstanceRef, DicomStudy, DicomUpload, DicomUploadResult } from './file.models';
import { FilesService } from './files.service';

const forbidden = (m: string) => throwError(() => ({ status: 403, error: { detail: m } }));

/**
 * The one gate for Study / Series views, viewer launches and DICOM uploads. The backend's radiology-scans
 * endpoints only check the role (see backend-requests.md), so the same PatientAccess / exam-queue scoping the
 * rest of the app uses is applied here: a study, series or upload is allowed only when the user may open that
 * patient (and, when it hangs off an exam, that exam). A UID or id alone never opens anything.
 * These are UI checks only: they do not replace server-side authorization, which must enforce the same rules.
 */
@Injectable({ providedIn: 'root' })
export class DicomAccess {
  private readonly api = inject(FilesService);
  private readonly access = inject(PatientAccess);
  private readonly exams = inject(ExamsService);
  private readonly auth = inject(AuthService);

  get studiesLinkedToExam() { return this.api.studiesLinkedToExam; }
  get canDeleteStudies() { return this.api.canDeleteStudies; }

  /** Patient scope, plus the exam scope (ExamsService is API-scoped: it 403/404s exams outside the user's queue). */
  canOpen(patientId: string, examId: string | null = null): Observable<boolean> {
    return this.access.canOpen(patientId).pipe(
      switchMap((ok) => (!ok ? of(false) : examId ? this.exams.get(examId).pipe(map((e) => e.patientId === patientId), catchError(() => of(false))) : of(true))));
  }

  listStudies(patientId: string, examId: string | null): Observable<DicomStudy[]> {
    return this.canOpen(patientId, examId).pipe(switchMap((ok) => (ok
      ? this.api.listStudies({ patientId, examId: this.api.studiesLinkedToExam ? examId ?? undefined : undefined })
      : forbidden('You do not have access to this patient\'s imaging.'))));
  }

  /** Re-checks the study's own patient before it is handed to a viewer (a study object is not trusted on its own). */
  getStudy(id: string): Observable<DicomStudy> {
    return this.api.getStudy(id).pipe(switchMap((s) => this.canOpen(s.patientId, s.examId).pipe(
      switchMap((ok) => (ok ? of(s) : forbidden('You do not have access to this study.'))))));
  }

  /** Instances of a series of `study`; refuses unless the user may open that study's patient and exam. */
  instances(study: DicomStudy, seriesId: string): Observable<DicomInstanceRef[]> {
    if (!study.series.some((s) => s.id === seriesId)) return forbidden('That series is not part of this study.');
    return this.canOpen(study.patientId, study.examId).pipe(switchMap((ok) => (ok ? this.api.instances(seriesId, study) : forbidden('You do not have access to this series.'))));
  }

  upload(input: DicomUpload): Observable<DicomUploadResult> {
    if (!this.auth.can('files.upload')) return forbidden('You cannot upload imaging.');
    return this.canOpen(input.patientId, input.examId).pipe(switchMap((ok) => (ok ? this.api.uploadStudy(input) : forbidden('You cannot upload to this patient or exam.'))));
  }

  delete(study: DicomStudy): Observable<void> {
    return this.canOpen(study.patientId, study.examId).pipe(switchMap((ok) => (ok ? this.api.deleteStudy(study.id) : forbidden('You do not have access to this study.'))));
  }
}
