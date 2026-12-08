import type { Gender, PagedResult, Patient, PatientInput } from '../models';

/** Actual wire DTOs. Do not assume list projections contain photo/timestamps. */
export interface PatientWire {
  id: string;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  phoneNumber: string;
  email: string | null;
  address: string | null;
  photoStorageKey?: string | null;
  createdAtUtc?: string;
  updatedAtUtc?: string | null;
  photoPath?: string | null; // registration response only; storage key, not a URL
}
export interface PatientPageWire {
  items: PatientWire[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export function patientFromWire(p: PatientWire, base: string, list = false): Patient {
  return {
    id: p.id, fullName: p.fullName, dateOfBirth: p.dateOfBirth, gender: p.gender,
    phone: p.phoneNumber, email: p.email ?? null, address: p.address ?? null,
    // List projection omits the key. Probe the authenticated endpoint; 404 => initials.
    photoUrl: list || p.photoStorageKey || p.photoPath
      ? `${base}/${encodeURIComponent(p.id)}/photo` : null,
    createdAt: p.createdAtUtc && !p.createdAtUtc.startsWith('0001-01-01') ? p.createdAtUtc : null,
    updatedAt: p.updatedAtUtc ?? null,
  };
}

export function pageFromWire(p: PatientPageWire, base: string): PagedResult<Patient> {
  return {
    items: p.items.map(item => patientFromWire(item, base, true)),
    page: p.page, pageSize: p.pageSize, totalCount: p.totalCount,
    totalPages: p.totalPages,
  };
}

export function patchBody(input: PatientInput) {
  return {
    fullName: input.fullName, dateOfBirth: input.dateOfBirth, gender: input.gender,
    phoneNumber: input.phone, email: input.email, address: input.address,
  };
}

export function createForm(input: PatientInput): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(patchBody(input))) {
    if (value !== null) fd.append(key, value);
  }
  if (input.photo) fd.append('photo', input.photo, input.photo.name);
  return fd;
}
