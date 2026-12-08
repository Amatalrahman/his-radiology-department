import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiErrorHandler } from '../api-error.handler';
import { AuthService } from './auth.service';
import { normalizeHttpError } from '../http-errors';

/** Credential endpoints: a 401 here means "wrong password", not "session expired". */
const PUBLIC_AUTH = [`${environment.apiBaseUrl}/auth/login`, `${environment.apiBaseUrl}/auth/register`];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(`${environment.apiBaseUrl}/`)) return next(req);

  const auth = inject(AuthService);
  const errors = inject(ApiErrorHandler);

  const token = auth.token();
  const authed = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  const isCredentialCall = PUBLIC_AUTH.some((u) => req.url.startsWith(u));

  return next(authed).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && !isCredentialCall) errors.handle(err.status);
      return throwError(() => err instanceof HttpErrorResponse ? normalizeHttpError(err) : err);
    }),
  );
};
