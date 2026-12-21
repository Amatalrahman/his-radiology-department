import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Capability } from '../capabilities';
import { map } from 'rxjs';
import { PatientAccess } from '../patients/patient-access.service';
import { AuthService } from './auth.service';

/** Signed in AND allowed to use the capability; otherwise /login (guest) or /forbidden. */
export const capabilityGuard = (cap: Capability): CanActivateFn => (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  return auth.can(cap) ? true : router.createUrlTree(['/forbidden']);
};

/**
 * The public Contact page is for visitors and patients. People who read the inbox
 * (Administrator, Staff) are sent to it instead of a form that would only message themselves.
 */
export const inboxReadersToInboxGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() && auth.can('inquiries.manage') ? inject(Router).createUrlTree(['/admin/inquiries']) : true;
};

/**
 * `patients/:id`: administrators and staff always; doctors only for linked patients; a patient only for themselves.
 * Anything else goes to /forbidden (the same page as a wrong role).
 */
export const patientAccessGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const id = route.paramMap.get('id') ?? '';
  return inject(PatientAccess).canOpen(id).pipe(map((ok) => ok || router.createUrlTree(['/forbidden'])));
};
