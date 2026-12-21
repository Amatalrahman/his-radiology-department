import { Capability } from './capabilities';
import { features } from './features';

export interface NavItem {
  label: string;
  link: string;
  /** Hidden when the module is off in this build. */
  enabled: boolean;
  /** Signed-out visitors see only public items. Undefined = public. */
  needs?: Capability;
  /** Highlight only on an exact URL match (Home). */
  exact?: boolean;
  /** Shown to signed-out visitors too. */
  public?: boolean;
  /** Hidden from anyone holding this capability (e.g. the public Contact page for the people who read the inbox). */
  hideWhen?: Capability;
}

/** Top navigation. The same capabilities also guard the routes, so a hidden link and a blocked URL always agree. */
export const NAV: readonly NavItem[] = [
  { label: 'Home', link: '/', enabled: true, public: true, exact: true },
  { label: 'Doctors', link: '/doctors', enabled: features.doctors, public: true },
  { label: 'Contact', link: '/contact', enabled: features.inquiries, public: true, hideWhen: 'inquiries.manage' },
  { label: 'Dashboard', link: '/dashboard', enabled: features.dashboard, needs: 'dashboard.view' },
  { label: 'Patients', link: '/patients', enabled: true, needs: 'patients.view' },
  { label: 'Appointments', link: '/appointments', enabled: features.appointments, needs: 'appointments.view' },
  { label: 'Exams', link: '/exams', enabled: features.exams, needs: 'exams.view' },
  { label: 'Inquiries', link: '/admin/inquiries', enabled: features.inquiries, needs: 'inquiries.manage' },
  { label: 'Users', link: '/admin/users', enabled: features.users, needs: 'users.manage' },
];
