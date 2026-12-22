export type InquiryStatus = 'Pending' | 'Resolved' | 'Rejected';
export const INQUIRY_STATUSES: readonly InquiryStatus[] = ['Pending', 'Resolved', 'Rejected'];

/** Contact message detail; list projections may omit message/response until opened. */
export interface InquiryRecord {
  id: string;
  fullName: string;
  email: string;
  subject: string;
  message: string;
  status: InquiryStatus;
  createdAtUtc: string;
  adminResponse: string | null;
}

export interface InquiryQuery {
  page: number;
  pageSize: number;
  status?: InquiryStatus | '';
  search?: string;
  searchField?: 'fullName' | 'email' | 'subject' | 'message';
}

export interface InquiryUpdate {
  status: InquiryStatus;
}
