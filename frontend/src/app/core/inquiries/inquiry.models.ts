export type InquiryStatus = 'New' | 'InProgress' | 'Resolved';
export const INQUIRY_STATUSES: readonly InquiryStatus[] = ['New', 'InProgress', 'Resolved'];

/** Inbox row (administrator / staff). */
export interface InquiryRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: InquiryStatus;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  internalNote: string | null;
  handledByName: string | null;
}

export interface InquiryQuery {
  page: number;
  pageSize: number;
  status?: InquiryStatus | '';
  search?: string;
}

export interface InquiryUpdate {
  status: InquiryStatus;
  internalNote: string | null;
}
