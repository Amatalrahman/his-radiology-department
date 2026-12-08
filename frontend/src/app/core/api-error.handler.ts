import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth/auth.service';
import { NoticeService } from './notice.service';

/**
 * One place that decides what a 401 / 403 means. Used by the HTTP interceptor
 * and by the mock services, so both behave the same.
 *
 *  401 -> sign out and go to /login (keeping the page the user was on)
 *  403 -> show a toast and stay signed in
 */
@Injectable({ providedIn: 'root' })
export class ApiErrorHandler {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);

  handle(status: number) {
    if (status === 401) this.unauthorized();
    else if (status === 403) this.notices.error('You do not have permission to do that.');
  }

  private unauthorized() {
    // Several parallel requests can fail together: only the first one signs out.
    if (!this.auth.isLoggedIn()) return;
    this.auth.clearSession();
    const returnUrl = this.router.url;
    const onAuthPage = returnUrl.startsWith('/login') || returnUrl.startsWith('/register');
    this.notices.show('Your session has ended. Please sign in again.', 'info');
    this.router.navigate(['/login'], onAuthPage ? {} : { queryParams: { returnUrl } });
  }
}
