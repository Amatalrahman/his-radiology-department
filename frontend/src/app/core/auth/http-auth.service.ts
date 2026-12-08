import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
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

  register(req: RegisterRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.url}/register`, req).pipe(tap((r) => this.startSession(r)));
  }

  me(): Observable<User> {
    return this.http.get<User>(`${this.url}/me`).pipe(tap((u) => this.updateUser(u)));
  }

  protected serverLogout(): Observable<unknown> {
    return this.http.post(`${this.url}/logout`, null);
  }
}
