import { seedGuid } from './mock-utils';

/** Seed record the mock "patient@radiologyhis.org" account points at (Layla Ahmed). */
export const MOCK_PATIENT_ID = seedGuid('pat00000', 2);
/** Seed doctor the mock "radiologist@radiologyhis.org" account points at. */
export const MOCK_DOCTOR_ID = seedGuid('doc00000', 1);
