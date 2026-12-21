import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth/auth.service';
import { NoticeService } from './notice.service';

/**
 * One place that decides what a failed status means. Used by the HTTP interceptor
 * and by the mock services, so both behave the same.
 *
 *  401 -> sign out and go to /login (keeping the page the user was on)
 *  403 -> show a toast and stay signed in
 *  0 / 5xx -> one deduplicated toast ("cannot reach the server" / "server problem")
 *  400 / 404 / 409 / 422 -> left to the page (it shows the API's message next to the action)
 */
@Injectable({ providedIn: 'root' })
export class ApiErrorHandler {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);
  private lastTransientToast = 0;

  handle(status: number) {
    if (status === 401) this.unauthorized();
    else if (status === 403) this.notices.error('You do not have permission to do that.');
    else if (status === 0) this.transient('Cannot reach the server. Check your connection and try again.');
    else if (status >= 500) this.transient('The server had a problem. Please try again in a moment.');
  }

  /** A list page can fire many requests at once; show the same toast at most every 5 s. */
  private transient(message: string) {
    const now = Date.now();
    if (now - this.lastTransientToast < 5000) return;
    this.lastTransientToast = now;
    this.notices.error(message);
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
