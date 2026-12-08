import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Role } from '../roles';
import { AuthService } from './auth.service';

/**
 * Allow only the roles listed in the route's `data.roles`.
 * Not signed in -> /login. Signed in with the wrong role -> /forbidden.
 */
export const roleGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isLoggedIn()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  const allowed = (route.data['roles'] as readonly Role[] | undefined) ?? [];
  const role = auth.role();
  return role && allowed.includes(role) ? true : router.createUrlTree(['/forbidden']);
};
