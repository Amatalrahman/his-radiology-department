import { Injectable, computed, signal } from '@angular/core';
import { Observable, map, of, timer } from 'rxjs';
import { LoginRequest, LoginResponse, User } from './models';

const SESSION_KEY = 'his.session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _user = signal<User | null>(this.restore());
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);

  // MOCK: Member 3 replaces the body with POST /api/auth/login
  login(req: LoginRequest): Observable<LoginResponse> {
    return timer(400).pipe(
      map(() => {
        if (req.username !== 'admin' || req.password !== 'Admin@123') {
          throw { status: 401, error: { title: 'Invalid username or password.' } };
        }
        const res: LoginResponse = {
          token: 'mock-token',
          expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
          user: { id: 1, username: 'admin', fullName: 'Radiology Admin', role: 'Staff' },
        };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(res));
        this._user.set(res.user);
        return res;
      }),
    );
  }

  // MOCK: Member 3 adds POST /api/auth/logout, but must still clear the session even if it fails
  logout(): Observable<void> {
    sessionStorage.removeItem(SESSION_KEY);
    this._user.set(null);
    return of(void 0);
  }

  private restore(): User | null {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as LoginResponse).user : null;
    } catch {
      return null;
    }
  }
}