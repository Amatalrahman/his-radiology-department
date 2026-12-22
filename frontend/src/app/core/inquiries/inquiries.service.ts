import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Inquiry, InquiryInput, PagedResult } from '../models';
import { InquiryQuery, InquiryRecord, InquiryUpdate } from './inquiry.models';

/**
 * Inquiries.
 *  - submit: public, POST /api/contactmessages
 *  - inbox, status, and responses: Administrator only.
 */
@Injectable()
export abstract class InquiriesService {
  abstract submit(input: InquiryInput): Observable<Inquiry>;
  abstract list(q: InquiryQuery): Observable<PagedResult<InquiryRecord>>;
  abstract get(id: string): Observable<InquiryRecord>;
  abstract update(id: string, input: InquiryUpdate): Observable<InquiryRecord>;
  abstract respond(id: string, response: string): Observable<InquiryRecord>;
}
