import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { NoticeService } from './notice.service';

export const featureGuard = (enabled: boolean): CanActivateFn => () => {
  if (enabled) return true;
  inject(NoticeService).show('This feature is not available in the connected backend yet.', 'info');
  return inject(Router).createUrlTree(['/']);
};
