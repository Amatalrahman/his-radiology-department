import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Inquiry, InquiryInput, PagedResult } from '../models';
import { InquiryQuery, InquiryRecord, InquiryUpdate } from './inquiry.models';

/**
 * Inquiries.
 *  - submit: public, POST /api/inquiries
 *  - list / get / update: Administrator or Staff (inbox)
 */
@Injectable()
export abstract class InquiriesService {
  abstract submit(input: InquiryInput): Observable<Inquiry>;
  abstract list(q: InquiryQuery): Observable<PagedResult<InquiryRecord>>;
  abstract get(id: string): Observable<InquiryRecord>;
  abstract update(id: string, input: InquiryUpdate): Observable<InquiryRecord>;
}
