import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { appointmentStore } from '../appointments/mock-appointments.service';
import { DoctorsService } from '../doctors/doctors.service';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { apiError, mockLinks, seedGuid } from '../mock/mock-utils';
import { PagedResult } from '../models';
import { paginate } from '../paging';
import { PatientsService } from '../patients/patients.service';
import { Exam, ExamCreate, ExamPrice, ExamQuery, ExamReportInput, ExamStatus } from './exam.models';
import { canAdvance, inRadiologistQueue, nextStatus, reportErrors } from './exam.rules';
import { ExamsService } from './exams.service';

const RADS = ['Dr. Amira Haddad', 'Dr. Salma Rashid'];
const PATS = ['Omar Hassan', 'Layla Ahmed', 'Youssef Ali', 'Mariam Khalil', 'Khalid Saeed', 'Nour Ibrahim'];
/** Sample values for mock mode only; the real ones are in the backend's Domain/Constants/ExamPrices.cs. */
const MOCK_PRICES: ExamPrice[] = [
  { modality: 'MRI', estimatedPrice: 3500, currency: 'EGP' },
  { modality: 'CT', estimatedPrice: 2000, currency: 'EGP' },
  { modality: 'XRay', estimatedPrice: 300, currency: 'EGP' },
  { modality: 'Ultrasound', estimatedPrice: 500, currency: 'EGP' },
];
const hoursAgo =(h: number) => new Date(Date.now() - h * 3600_000).toISOString();

function seed(): Exam[] {
  const mk = (n: number, pat: number, modality: Exam['modality'], body: string, status: Exam['status'], priority: Exam['priority'], ageH: number): Exam => {
    const stages: Exam['status'][] = ['Pending', 'CheckedIn', 'InProgress', 'AwaitingReview', 'ReportFinalized'];
    const upto = stages.indexOf(status);
    const finalized = status === 'ReportFinalized';
    return {
      id: seedGuid('exm00000', n), patientId: seedGuid('pat00000', pat), patientName: PATS[pat - 1],
      requestedById: seedGuid('acc00000', 4), requestedByName: 'Dr. Reem Darwish',
      assignedRadiologistId: seedGuid('doc00000', 1), assignedRadiologistName: RADS[0],
      modality, bodyPart: body, clinicalIndication: `${body} assessment, symptoms persisting for several weeks.`, priority,
      sourceAppointmentId: null, status, requestedAtUtc: hoursAgo(ageH), scheduledAtUtc: hoursAgo(ageH - 4),
      report: upto >= 3 ? {
        findings: 'No acute abnormality. Mild degenerative change noted.', impression: 'Unremarkable study for age.',
        outcome: 'Normal', followUp: { recommended: false, recommendation: null, followUpInDays: null },
        authorName: RADS[0], finalizedAtUtc: finalized ? hoursAgo(ageH - 20) : null, updatedAtUtc: hoursAgo(ageH - 18),
      } : null,
      statusHistory: stages.slice(0, upto + 1).map((s, i) => ({
        status: s, changedAtUtc: hoursAgo(ageH - i * 6), changedByName: s === 'Pending' ? 'Dr. Reem Darwish' : i < 3 ? 'Staff Account' : RADS[0],
        note: s === 'Pending' ? 'Exam requested' : null,
      })),
    };
  };
  return [
    mk(1, 2, 'MRI', 'Brain', 'Pending', 'Urgent', 3),
    mk(2, 1, 'CT', 'Chest', 'CheckedIn', 'Routine', 26),
    mk(3, 3, 'Ultrasound', 'Abdomen', 'InProgress', 'Routine', 30),
    mk(4, 4, 'XRay', 'Left knee', 'AwaitingReview', 'Stat', 40),
    mk(5, 5, 'MRI', 'Lumbar spine', 'AwaitingReview', 'Routine', 52),
    mk(6, 6, 'CT', 'Abdomen and pelvis', 'ReportFinalized', 'Routine', 120),
    mk(7, 2, 'XRay', 'Right shoulder', 'ReportFinalized', 'Routine', 200),
    mk(8, 1, 'Ultrasound', 'Thyroid', 'Pending', 'Routine', 6),
  ];
}

export const examStore = new JsonStore<Exam>('his.mock.exams.v2', seed);

mockLinks.register((patientId) => {
  const n = examStore.all().filter((e) => e.patientId === patientId).length;
  return n ? `${n} exam${n === 1 ? '' : 's'}` : null;
});

@Injectable()
export class MockExamsService extends ExamsService {
  private readonly ctx = mockContext();
  private readonly patients = inject(PatientsService);
  private readonly doctors = inject(DoctorsService);

  list(q: ExamQuery): Observable<PagedResult<Exam>> {
    return this.ctx.run(() => {
      this.ctx.require('exams.view');
      const term = (q.search ?? '').trim().toLowerCase();
      const rows = examStore.all()
        .filter((e) => this.visible(e))
        .filter((e) => !q.status || e.status === q.status)
        .filter((e) => !q.modality || e.modality === q.modality)
        .filter((e) => !q.priority || e.priority === q.priority)
        .filter((e) => !q.patientId || e.patientId === q.patientId)
        .filter((e) => !term || e.patientName.toLowerCase().includes(term) || e.bodyPart.toLowerCase().includes(term))
        .sort((a, b) => b.requestedAtUtc.localeCompare(a.requestedAtUtc));
      return paginate(rows.map((e) => this.forCaller(structuredClone(e))), q.page, q.pageSize);
    });
  }

  get(id: string): Observable<Exam> {
    return this.ctx.run(() => {
      this.ctx.require('exams.view');
      return this.forCaller(structuredClone(this.find(id)));
    });
  }

  /** Same rule as the API: a Patient never receives a draft report. */
  private forCaller(e: Exam): Exam {
    if (this.ctx.auth.user()?.role === 'Patient' && !e.report?.finalizedAtUtc) e.report = null;
    return e;
  }

  prices(): Observable<ExamPrice[]> {
    return this.ctx.run(() => {
      this.ctx.require('exams.request');
      return structuredClone(MOCK_PRICES);
    });
  }

  create(input: ExamCreate): Observable<Exam> {
    return this.ctx.runAsync(async () => {
      this.ctx.require('exams.request');
      const u = this.ctx.auth.user()!;
      const errors: Record<string, string[]> = {};
      if (!input.bodyPart.trim()) errors['bodyPart'] = ['Body part is required.'];
      if (!input.clinicalIndication.trim()) errors['clinicalIndication'] = ['Clinical indication is required.'];
      if (Object.keys(errors).length) throw apiError(400, 'One or more validation errors occurred.', errors);
      if (input.sourceAppointmentId) {
        const a = appointmentStore.find(input.sourceAppointmentId);
        if (!a) throw apiError(404, 'The source appointment was not found.');
        if (a.patientId !== input.patientId) throw apiError(409, 'The appointment belongs to a different patient.');
      }
      const patient = await firstValueFrom(this.patients.get(input.patientId));
      const rad = input.assignedRadiologistId ? await firstValueFrom(this.doctors.get(input.assignedRadiologistId)) : null;
      const now = new Date().toISOString();
      const exam: Exam = {
        id: crypto.randomUUID(), patientId: patient.id, patientName: patient.fullName, requestedById: u.id, requestedByName: u.fullName,
        assignedRadiologistId: rad?.id ?? null, assignedRadiologistName: rad?.fullName ?? null,
        modality: input.modality, bodyPart: input.bodyPart.trim(), clinicalIndication: input.clinicalIndication.trim(), priority: input.priority,
        sourceAppointmentId: input.sourceAppointmentId, status: 'Pending', requestedAtUtc: now, scheduledAtUtc: input.scheduledAtUtc,
        report: null, statusHistory: [{ status: 'Pending', changedAtUtc: now, changedByName: u.fullName, note: 'Exam requested' }],
      };
      return structuredClone(examStore.add(exam));
    });
  }

  advance(id: string, status: ExamStatus, note: string | null): Observable<Exam> {
    return this.ctx.runAsync(async () => {
      this.ctx.require('exams.view');
      const u = this.ctx.auth.user()!;
      const e = this.find(id);
      if (nextStatus(e.status) !== status) {
        throw apiError(409, `An exam that is ${e.status} cannot move to ${status}. The workflow only moves one stage forward.`);
      }
      if (!canAdvance(u.role, e)) throw apiError(403, 'Forbidden');
      if (status === 'ReportFinalized') {
        if (!e.report) throw apiError(409, 'A report with findings and an impression is required before finalizing.');
        const errs = reportErrors(e.report);
        if (Object.keys(errs).length) throw apiError(409, 'The report is incomplete. Add findings and an impression before finalizing.');
        e.report.finalizedAtUtc = new Date().toISOString();
      }
      await this.claim(e, u);
      e.status = status;
      e.statusHistory.push({ status, changedAtUtc: new Date().toISOString(), changedByName: u.fullName, note: note?.trim() || null });
      examStore.persist();
      return structuredClone(e);
    });
  }

  saveReport(id: string, input: ExamReportInput): Observable<Exam> {
    return this.ctx.runAsync(async () => {
      this.ctx.require('exams.report');
      const u = this.ctx.auth.user()!;
      const e = this.find(id);
      if (e.status !== 'AwaitingReview') throw apiError(409, e.status === 'ReportFinalized' ? 'This report is finalized and can no longer be edited.' : 'A report can only be written once the exam is awaiting review.');
      const errs = reportErrors(input);
      if (Object.keys(errs).length) throw apiError(400, 'One or more validation errors occurred.', errs);
      await this.claim(e, u);
      e.report = {
        findings: input.findings.trim(), impression: input.impression.trim(), outcome: input.outcome,
        followUp: input.followUp.recommended ? { ...input.followUp, recommendation: input.followUp.recommendation?.trim() ?? null } : { recommended: false, recommendation: null, followUpInDays: null },
        authorName: u.fullName, finalizedAtUtc: null, updatedAtUtc: new Date().toISOString(),
      };
      examStore.persist();
      return structuredClone(e);
    });
  }

  /**
   * Working an exam claims it. A Radiologist who moves or reports an unassigned exam becomes its assigned radiologist, so the
   * exam stays in their queue and the patient stays in their Patients list. (Staff/Admin moving an exam never claims it.)
   */
  private async claim(e: Exam, u: { role: string; doctorId?: string | null }) {
    if (u.role !== 'Radiologist' || !u.doctorId || e.assignedRadiologistId) return;
    const d = await firstValueFrom(this.doctors.get(u.doctorId));
    e.assignedRadiologistId = d.id;
    e.assignedRadiologistName = d.fullName;
  }

  private find(id: string): Exam {
    const e = examStore.find(id);
    if (!e) throw apiError(404, 'Exam not found.');
    if (!this.visible(e)) throw apiError(403, 'Forbidden');
    return e;
  }

  private visible(e: Exam): boolean {
    const u = this.ctx.auth.user();
    if (!u) return false;
    if (u.role === 'Patient') return e.patientId === u.patientId;
    // Radiologists see an exam once the patient is checked in (so they can start the scan) and through review;
    // Pending exams are still a front-desk matter.
    if (u.role === 'Radiologist') return inRadiologistQueue(e, u.doctorId);
    if (u.role === 'ReferringPhysician') return e.requestedByName === u.fullName || e.requestedById === u.id;
    return true;
  }
}
