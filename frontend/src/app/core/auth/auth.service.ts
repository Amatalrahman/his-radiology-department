import { Injectable, computed, signal } from '@angular/core';
import { Observable, catchError, defaultIfEmpty, map, of, take, tap } from 'rxjs';
import { LoginRequest, LoginResponse, RegisterRequest, User } from '../models';
import { Capability, hasCapability } from '../capabilities';
import { modes } from '../modes';
import { Role, canManageDoctors, canManagePatients, canViewPatients } from '../roles';

const SESSION_KEY = modes.auth === 'mock' ? 'his.session.mock.v2' : 'his.session.http.v2';

/**
 * Contract + shared session state.
 * Both implementations share the same session state; everything
 * about the session (token, user, role helpers, logout) lives here so both behave the same.
 */
@Injectable()
export abstract class AuthService {
  private readonly session = signal<LoginResponse | null>(readSession());

  readonly user = computed<User | null>(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);
  readonly role = computed<Role | null>(() => this.user()?.role ?? null);
  readonly canViewPatients = computed(() => canViewPatients(this.role()));
  readonly canManagePatients = computed(() => canManagePatients(this.role()));
  readonly canManageDoctors = computed(() => canManageDoctors(this.role()));

  /** Capability check for templates and guards (reads the role signal, so it is reactive). */
  can(cap: Capability): boolean {
    return hasCapability(this.role(), cap);
  }

  /** POST /api/auth/login */
  abstract login(req: LoginRequest): Observable<LoginResponse>;
  /** POST /api/auth/register (creates a Patient account and signs it in) */
  abstract register(req: RegisterRequest): Observable<LoginResponse>;
  /** Current user (login snapshot in live mode; no GET /auth/me endpoint yet). */
  abstract me(): Observable<User>;
  /** POST /api/auth/logout. Failures are ignored; the local session is cleared regardless. */
  protected abstract serverLogout(): Observable<unknown>;

  logout(): Observable<void> {
    return this.serverLogout().pipe(
      catchError(() => of(null)),
      defaultIfEmpty(null),
      take(1),
      tap(() => this.clearSession()), // cleared before the caller navigates away
      map(() => undefined),
    );
  }

  clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage unavailable */
    }
    this.session.set(null);
  }

  /** Refresh the stored user (e.g. after GET /me) without touching the token. */
  protected updateUser(user: User) {
    const s = this.session();
    if (s) this.startSession({ ...s, user });
  }

  protected startSession(res: LoginResponse) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(res));
    } catch {
      /* storage unavailable: session lives in memory only */
    }
    this.session.set(res);
  }
}

function readSession(): LoginResponse | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as LoginResponse;
    if (!s?.token || !s.user || typeof s.user.id !== 'string') return null; // old v1.0 sessions (numeric ids)
    if (s.expiresAt && Date.parse(s.expiresAt) <= Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}
