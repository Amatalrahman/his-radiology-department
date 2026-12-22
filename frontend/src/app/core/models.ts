import type { Role } from './roles';

export type Gender = 'Male' | 'Female';
export const GENDERS: readonly Gender[] = ['Male', 'Female'];

/** All IDs are Guid strings. There is intentionally no patientNumber anywhere. */
export interface User {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  /** Set by M3 once login returns it; optional until then. */
  patientId?: string | null;
  doctorId?: string | null;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  dateOfBirth: string; // yyyy-MM-dd
  gender: Gender;
  phone: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: User;
}

export interface Patient {
  id: string;
  fullName: string;
  dateOfBirth: string; // yyyy-MM-dd
  gender: Gender;
  phone: string;
  email: string | null;
  address: string | null;
  photoUrl: string | null; // protected API route in HTTP mode; blob/data URL in mock mode
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export type PatientSort = 'newest' | 'oldest' | 'name';

export interface PatientQuery {
  page: number;
  pageSize: number;
  /** Matches full name or phone (case-insensitive). */
  search?: string;
  /** Server-side order; default newest first. */
  sort?: PatientSort;
}

export interface PatientInput {
  fullName: string;
  dateOfBirth: string; // yyyy-MM-dd
  gender: Gender;
  phone: string;
  email: string | null;
  address: string | null;
  photo: File | null; // new photo, if any
  removePhoto?: boolean; // edit only
}

export interface Doctor {
  id: string;
  fullName: string;
  specialty: string;
  bio: string;
  yearsOfExperience: number;
  photoUrl: string | null;
  email: string | null;
  /** Returned only after account creation; never persisted in browser storage. */
  temporaryPassword?: string;
  /**
   * Role of the account linked to this doctor. Only returned to an Administrator
   * (omitted for everyone else); null when the doctor has no linked account.
   */
  role?: Role | null;
  /**
   * Public classification: Radiologist = imaging specialist, ReferringPhysician = any non-radiology specialty that
   * refers patients for imaging. Unlike `role` this is returned to every signed-in caller (and the public list),
   * so directories and pickers can group correctly. Older backends omit it; the UI then falls back to the specialty.
   */
  kind?: 'Radiologist' | 'ReferringPhysician' | null;
}

export interface DoctorInput {
  fullName: string;
  specialty: string;
  bio: string;
  yearsOfExperience: number;
  email: string;
  role: Role;
  photo: File | null; // new photo, if any
  removePhoto?: boolean; // edit only
}

export interface InquiryInput {
  fullName: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
}

export interface Inquiry {
  id: string;
  createdAt: string;
}
