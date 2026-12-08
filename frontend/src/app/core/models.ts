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

export interface PatientQuery {
  page: number;
  pageSize: number;
  /** Matches full name or phone. */
  search?: string;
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
  /**
   * Role of the account linked to this doctor. Only returned to an Administrator
   * (omitted for everyone else); null when the doctor has no linked account.
   */
  role?: Role | null;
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
