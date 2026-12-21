import { environment } from '../../environments/environment';
import type { DevBypass, ModuleMode, ModuleModes } from '../../environments/environment.model';

export const modes: ModuleModes = environment.modes;
export const devBypass: DevBypass = environment.devBypass;

/** true when the module is available in this build (mock or real). */
export const isOn = (m: keyof ModuleModes): boolean => modes[m] !== 'off';
export const isMock = (m: keyof ModuleModes): boolean => modes[m] === 'mock';

/** Throws at startup for combinations that cannot work. */
export function assertValidModes(m: ModuleModes = modes) {
  if (environment.production && Object.values(devBypass).some(Boolean)) {
    throw new Error('devBypass flags must all be false in a production build.');
  }
  const entries = Object.entries(m) as [keyof ModuleModes, ModuleMode][];
  if (m.auth === 'mock') {
    // dicomViewer 'http' embeds a URL; it never calls the API with the session token.
    const bad = entries.filter(([k, v]) => v === 'http' && k !== 'dicomViewer').map(([k]) => k);
    if (bad.length) throw new Error(`auth is 'mock', so these modules cannot be 'http' (mock tokens are rejected by the API): ${bad.join(', ')}`);
  }
  if (m.registration === 'mock' && m.auth !== 'mock') {
    throw new Error("registration can be 'mock' only together with auth 'mock'.");
  }
}
