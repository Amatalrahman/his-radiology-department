/**
 * Radiologist vs Referring physician. Pure (no Angular) so the contract tests cover it.
 *  Radiologist        – imaging specialist: reads studies, writes reports, is assignable to an exam.
 *  ReferringPhysician – any other specialty (internal medicine, orthopaedics, oncology…): requests imaging for their patients.
 */
export type DoctorKind = 'Radiologist' | 'ReferringPhysician';

export interface KindedDoctor { fullName: string; specialty: string; kind?: DoctorKind | null; role?: string | null }

export const DOCTOR_KIND_LABEL: Record<DoctorKind, string> = { Radiologist: 'Radiologist', ReferringPhysician: 'Referring physician' };
export const DOCTOR_KIND_PLURAL: Record<DoctorKind, string> = { Radiologist: 'Radiologists', ReferringPhysician: 'Referring physicians' };
export const DOCTOR_KIND_HINT: Record<DoctorKind, string> = {
  Radiologist: 'Imaging specialists who read studies and write reports.',
  ReferringPhysician: 'Non-radiology specialists who refer patients for imaging.',
};
export const DOCTOR_KINDS: readonly DoctorKind[] = ['Radiologist', 'ReferringPhysician'];

/** Used only when the API gives neither `kind` nor `role`. */
const IMAGING = /radiolog|imaging|sonograph|nuclear medicine/i;

export function doctorKind(d: KindedDoctor): DoctorKind {
  if (d.kind === 'Radiologist' || d.kind === 'ReferringPhysician') return d.kind;
  if (d.role === 'Radiologist' || d.role === 'ReferringPhysician') return d.role;
  return IMAGING.test(d.specialty) ? 'Radiologist' : 'ReferringPhysician';
}

export const isRadiologist = (d: KindedDoctor) => doctorKind(d) === 'Radiologist';

/** Use the linked role when returned; the service remains authoritative for public doctor listings. */
export const isBookableDoctor = (d: KindedDoctor) => d.role != null ? d.role === 'ReferringPhysician' : !isRadiologist(d);

/** Only imaging specialists can be assigned to an exam. */
export const assignableRadiologists = <T extends KindedDoctor>(list: readonly T[]): T[] => list.filter(isRadiologist);

export interface DoctorGroup<T> { kind: DoctorKind; label: string; hint: string; items: T[] }

/** Radiologists first, then referring physicians; empty groups are dropped; names stay in the order given. */
export function groupDoctors<T extends KindedDoctor>(list: readonly T[]): DoctorGroup<T>[] {
  return DOCTOR_KINDS
    .map((kind) => ({ kind, label: DOCTOR_KIND_PLURAL[kind], hint: DOCTOR_KIND_HINT[kind], items: list.filter((d) => doctorKind(d) === kind) }))
    .filter((g) => g.items.length > 0);
}
