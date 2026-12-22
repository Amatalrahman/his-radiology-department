import { isMock, isOn, modes } from './modes';

/** UI switches derived from the per-module modes (environment.modes). */
export const features = {
  selfRegistration: isOn('registration'),
  doctors: isOn('doctors'),
  inquiries: isOn('inquiries'),
  users: isMock('users'),
  profiles: isOn('profiles'),
  appointments: isOn('appointments'),
  exams: isOn('exams'),
  files: isOn('files'),
  dashboard: isMock('dashboard'),
  patientDelete: true,
  /** The patient API has no DELETE-photo endpoint yet; only the mock supports removal. */
  photoRemoval: isMock('patients'),
  mockMode: Object.values(modes).some((m) => m === 'mock'),
} as const;

export const mockModules = () =>
  Object.entries(modes).filter(([, m]) => m === 'mock').map(([k]) => k);
