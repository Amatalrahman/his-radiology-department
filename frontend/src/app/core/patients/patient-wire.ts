import type { Gender, PagedResult, Patient, PatientInput, PatientQuery } from '../models';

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
  /** List/detail projections: whether a photo is stored (lets the UI skip a 404 probe). */
  hasPhoto?: boolean;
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
    // `hasPhoto` (when the API sends it) avoids a 404 probe per row; without it, probe the
    // authenticated endpoint and fall back to initials on 404.
    photoUrl: (p.hasPhoto ?? (list || !!p.photoStorageKey || !!p.photoPath))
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

/** Query string for GET /patients (single endpoint: paging + search + sort). */
export function patientListParams(q: PatientQuery): Record<string, string> {
  const params: Record<string, string> = { page: String(q.page), pageSize: String(q.pageSize) };
  const search = q.search?.trim();
  if (search) params['search'] = search;
  params['sort'] = q.sort ?? 'newest';
  return params;
}

/**
 * PATCH /patients/{id} body. The backend treats an omitted/null field as "keep" and an empty
 * string as "clear", so a blank optional field is sent as "".
 */
export function patchBody(input: PatientInput) {
  return {
    fullName: input.fullName, dateOfBirth: input.dateOfBirth, gender: input.gender,
    phoneNumber: input.phone, email: input.email ?? '', address: input.address ?? '',
  };
}

/**
 * Patient self-service: the ONLY fields a Patient may change on their own record. The body carries just these three keys
 * (PATCH /patients/{id}); omitted fields mean "keep", so name, date of birth, gender and photo can never be touched from here.
 * A blank optional field is sent as "" (clear).
 */
export interface PatientContactInput { phone: string; email: string | null; address: string | null }
export function contactPatchBody(c: PatientContactInput) {
  return { phoneNumber: c.phone.trim(), email: (c.email ?? '').trim(), address: (c.address ?? '').trim() };
}

/** POST /patients multipart body: blank optional fields are left out. */
export function createForm(input: PatientInput): FormData {
  const fd = new FormData();
  fd.append('fullName', input.fullName);
  fd.append('dateOfBirth', input.dateOfBirth);
  fd.append('gender', input.gender);
  fd.append('phoneNumber', input.phone);
  if (input.email) fd.append('email', input.email);
  if (input.address) fd.append('address', input.address);
  if (input.photo) fd.append('photo', input.photo, input.photo.name);
  return fd;
}
