import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { apiError, respond, seedGuid } from '../mock/mock-utils';
import { Inquiry, InquiryInput, PagedResult } from '../models';
import { paginate } from '../paging';
import { InquiryQuery, InquiryRecord, InquiryUpdate } from './inquiry.models';
import { InquiriesService } from './inquiries.service';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

export const inquiryStore = new JsonStore<InquiryRecord>('his.mock.inquiries.v1', () => [
  { id: seedGuid('inq00000', 1), fullName: 'Hala Fouad', email: 'hala.fouad@example.com', phone: '+971501110001', subject: 'MRI preparation',
    message: 'Do I need to fast before a knee MRI, and can I bring a family member into the room?', status: 'New',
    createdAtUtc: hoursAgo(3), updatedAtUtc: null, internalNote: null, handledByName: null },
  { id: seedGuid('inq00000', 2), fullName: 'Samir Aziz', email: 'samir.aziz@example.com', phone: null, subject: 'Report copy request',
    message: 'Please send me a copy of my CT report from last month.', status: 'InProgress',
    createdAtUtc: hoursAgo(30), updatedAtUtc: hoursAgo(20), internalNote: 'Verifying identity by phone.', handledByName: 'Staff Account' },
  { id: seedGuid('inq00000', 3), fullName: 'Rana Khoury', email: 'rana.khoury@example.com', phone: '+971501110003', subject: 'Opening hours',
    message: 'Are you open on Saturdays?', status: 'Resolved',
    createdAtUtc: hoursAgo(80), updatedAtUtc: hoursAgo(70), internalNote: 'Answered by email.', handledByName: 'Staff Account' },
]);

@Injectable()
export class MockInquiriesService extends InquiriesService {
  private readonly ctx = mockContext();

  submit(input: InquiryInput): Observable<Inquiry> {
    return respond(() => {
      const rec: InquiryRecord = {
        id: crypto.randomUUID(), fullName: input.fullName.trim(), email: input.email.trim(), phone: input.phone,
        subject: input.subject.trim(), message: input.message.trim(), status: 'New',
        createdAtUtc: new Date().toISOString(), updatedAtUtc: null, internalNote: null, handledByName: null,
      };
      inquiryStore.add(rec);
      return { id: rec.id, createdAt: rec.createdAtUtc };
    }, 500);
  }

  list(q: InquiryQuery): Observable<PagedResult<InquiryRecord>> {
    return this.ctx.run(() => {
      this.ctx.require('inquiries.manage');
      const term = (q.search ?? '').trim().toLowerCase();
      const rows = inquiryStore.all()
        .filter((r) => !q.status || r.status === q.status)
        .filter((r) => !term || [r.fullName, r.email, r.subject, r.message].some((v) => v.toLowerCase().includes(term)))
        .sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc));
      return paginate(rows.map((r) => ({ ...r })), q.page, q.pageSize);
    });
  }

  get(id: string): Observable<InquiryRecord> {
    return this.ctx.run(() => {
      this.ctx.require('inquiries.manage');
      const r = inquiryStore.find(id);
      if (!r) throw apiError(404, 'Inquiry not found.');
      return { ...r };
    });
  }

  update(id: string, input: InquiryUpdate): Observable<InquiryRecord> {
    return this.ctx.run(() => {
      this.ctx.require('inquiries.manage');
      const r = inquiryStore.update(id, {
        status: input.status, internalNote: input.internalNote, updatedAtUtc: new Date().toISOString(), handledByName: 'Staff Account',
      });
      if (!r) throw apiError(404, 'Inquiry not found.');
      return { ...r };
    });
  }
}
