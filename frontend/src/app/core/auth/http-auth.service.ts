import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginRequest, LoginResponse, RegisterRequest, User } from '../models';
import { modes } from '../modes';
import { AuthService } from './auth.service';

@Injectable()
export class HttpAuthService extends AuthService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/auth`;

  login(req: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.url}/login`, req).pipe(tap((r) => this.startSession(r)));
  }

  /** POST /auth/register -> same body as login (token + user). Needs modes.registration = 'http'. */
  register(req: RegisterRequest): Observable<LoginResponse> {
    if (modes.registration !== 'http') {
      return throwError(() => new HttpErrorResponse({ status: 501, error: { title: 'Self-registration is not available yet.' } }));
    }
    const body = {
      fullName: req.fullName, email: req.email, password: req.password,
      dateOfBirth: req.dateOfBirth, gender: req.gender, phoneNumber: req.phone,
    };
    return this.http.post<LoginResponse>(`${this.url}/register`, body).pipe(tap((r) => this.startSession(r)));
  }

  /** GET /auth/me refreshes the user (including patientId / doctorId); until it exists, the login snapshot is used. */
  me(): Observable<User> {
    if (modes.registration === 'http') {
      return this.http.get<User>(`${this.url}/me`).pipe(tap((u) => this.updateUser(u)));
    }
    const user = this.user();
    return user ? of(user) : throwError(() => new HttpErrorResponse({ status: 401 }));
  }

  protected serverLogout(): Observable<unknown> {
    return this.http.post(`${this.url}/logout`, null);
  }
}
