import type { Role } from '../role-names';

/** Administrator view of an account. `patientId` / `doctorId` link it to a profile. */
export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  patientId: string | null;
  doctorId: string | null;
  createdAtUtc: string;
  lastLoginUtc: string | null;
}

export interface UserQuery {
  page: number;
  pageSize: number;
  search?: string;
  role?: Role | '';
  /** 'true' | 'false' | '' (any) */
  active?: 'true' | 'false' | '';
}

export interface UserCreate {
  fullName: string;
  email: string;
  role: Role;
  patientId: string | null;
  doctorId: string | null;
}

export interface UserUpdate {
  fullName: string;
  role: Role;
  isActive: boolean;
  patientId: string | null;
  doctorId: string | null;
}

/** Returned once; the first-password decision (temporary password vs set-password email) is with Member 1. */
export interface UserCreated {
  user: UserAccount;
  temporaryPassword: string | null;
}
