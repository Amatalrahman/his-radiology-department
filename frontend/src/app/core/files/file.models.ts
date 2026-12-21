export const FILE_KINDS = ['Scan', 'Report', 'Referral', 'Other'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

/** Uploaded document or image attached to a patient (optionally to an exam). Bytes are fetched separately, with auth. */
export interface FileRecord {
  id: string;
  patientId: string;
  examId: string | null;
  kind: FileKind;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  description: string | null;
  uploadedByName: string;
  uploadedAtUtc: string;
}

export interface FileQuery {
  patientId?: string;
  examId?: string;
  kind?: FileKind | '';
}

export interface FileUpload {
  file: File;
  patientId: string;
  examId: string | null;
  kind: FileKind;
  description: string | null;
}

/** Client-side limits (the server re-validates). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const ALLOWED_FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const;
export const ALLOWED_FILE_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp';

export function validateUpload(file: File): string | null {
  if (file.size === 0) return 'The file is empty.';
  if (file.size > MAX_FILE_BYTES) return 'The file is larger than 25 MB.';
  if (!(ALLOWED_FILE_TYPES as readonly string[]).includes(file.type)) return 'Only PDF, PNG, JPG and WebP files can be uploaded here.';
  return null;
}

export const isImage = (contentType: string) => contentType.startsWith('image/');
export const isPdf = (contentType: string) => contentType === 'application/pdf';

// ---- DICOM ----

export interface DicomSeries {
  id: string;
  /** DICOM SeriesInstanceUID. null on legacy records the backend stored without one. */
  seriesInstanceUid: string | null;
  seriesNumber: number;
  description: string;
  modality: string;
  instanceCount: number;
}

/** One imaging study (a set of series). Frames are rendered server-side to images for the viewer. */
export interface DicomStudy {
  id: string;
  /** DICOM StudyInstanceUID. null on legacy records the backend stored without one. */
  studyInstanceUid: string | null;
  patientId: string;
  examId: string | null;
  studyDescription: string;
  studyDateUtc: string | null;
  modality: string;
  series: DicomSeries[];
  /** Optional deep link to an external viewer (OHIF or similar) the backend can provide. */
  viewerUrl: string | null;
  uploadedByName: string;
  uploadedAtUtc: string;
  /** Grouping problems the client found (computed from the UIDs; the backend sends none). */
  warnings?: string[];
}

/** Result of uploading a batch: the studies the files ended up in (a batch can span studies) plus per-file failures. */
export interface DicomUploadResult {
  studies: DicomStudy[];
  uploaded: number;
  failed: { name: string; message: string }[];
}

export interface DicomInstanceRef {
  id: string;
  instanceNumber: number;
  /** GET (authenticated) returning an image/png of the frame. */
  renderedUrl: string;
}

export interface DicomUpload {
  files: File[];
  patientId: string;
  examId: string | null;
}

export const MAX_DICOM_BYTES = 500 * 1024 * 1024;
