import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Inquiry, InquiryInput } from '../models';

/** Public contact form. POST /api/inquiries. */
@Injectable()
export abstract class InquiriesService {
  abstract submit(input: InquiryInput): Observable<Inquiry>;
}
