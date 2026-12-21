import { inject } from '@angular/core';
import { Observable, from, switchMap } from 'rxjs';
import { ApiErrorHandler } from '../api-error.handler';
import { AuthService } from '../auth/auth.service';
import { Capability } from '../capabilities';
import { apiError, reportErrors, respond } from './mock-utils';

/**
 * Shared plumbing for mock services (they already extend their abstract service, so this is
 * composition: `private readonly ctx = mockContext();` inside the class body).
 * Delay, capability checks, and the same 401/403 handling as the HTTP interceptor.
 */
export class MockContext {
  constructor(readonly auth: AuthService, private readonly errors: ApiErrorHandler) {}

  requireSignedIn() {
    if (!this.auth.isLoggedIn()) throw apiError(401, 'Unauthorized');
  }

  require(cap: Capability) {
    this.requireSignedIn();
    if (!this.auth.can(cap)) throw apiError(403, 'Forbidden');
  }

  run<T>(fn: () => T, delayMs?: number): Observable<T> {
    return reportErrors(respond(fn, delayMs), (s) => this.errors.handle(s));
  }

  runAsync<T>(fn: () => Promise<T>): Observable<T> {
    return reportErrors(respond(() => null).pipe(switchMap(() => from(fn()))), (s) => this.errors.handle(s));
  }
}

/** Call from a field initializer of an injectable class. */
export const mockContext = () => new MockContext(inject(AuthService), inject(ApiErrorHandler));
