import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginRequest, LoginResponse, RegisterRequest, User } from '../models';
import { AuthService } from './auth.service';

@Injectable()
export class HttpAuthService extends AuthService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/auth`;

  login(req: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.url}/login`, req).pipe(tap((r) => this.startSession(r)));
  }

  register(_req: RegisterRequest): Observable<LoginResponse> {
    return throwError(() => new HttpErrorResponse({ status: 501, error: { title: 'Self-registration is not implemented.' } }));
  }

  me(): Observable<User> {
    const user = this.user();
    return user ? of(user) : throwError(() => new HttpErrorResponse({ status: 401 }));
  }

  protected serverLogout(): Observable<unknown> {
    return this.http.post(`${this.url}/logout`, null);
  }
}
