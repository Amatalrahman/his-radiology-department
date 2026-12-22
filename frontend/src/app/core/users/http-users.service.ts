import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../models';
import { queryRecord } from '../paging';
import { UserAccount, UserCreate, UserCreated, UserQuery, UserUpdate } from './user.models';
import { UsersService } from './users.service';

/** The API does not record sign-ins yet, so `lastLoginUtc` is absent. */
type UserWire = Omit<UserAccount, 'lastLoginUtc'> & { lastLoginUtc?: string | null };

@Injectable()
export class HttpUsersService extends UsersService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/users`;

  list(q: UserQuery): Observable<PagedResult<UserAccount>> {
    return this.http.get<PagedResult<UserWire>>(this.url, { params: queryRecord(q) })
      .pipe(map((r) => ({ ...r, items: r.items.map(toAccount) })));
  }

  get(id: string): Observable<UserAccount> {
    return this.http.get<UserWire>(this.one(id)).pipe(map(toAccount));
  }

  create(input: UserCreate): Observable<UserCreated> {
    return this.http.post<{ user: UserWire; temporaryPassword: string | null }>(this.url, input)
      .pipe(map((r) => ({ user: toAccount(r.user), temporaryPassword: r.temporaryPassword })));
  }

  update(id: string, input: UserUpdate): Observable<UserAccount> {
    return this.http.put<UserWire>(this.one(id), input).pipe(map(toAccount));
  }

  resetPassword(id: string): Observable<{ temporaryPassword: string | null }> {
    return this.http.post<{ temporaryPassword: string | null }>(`${this.one(id)}/reset-password`, null);
  }

  private one(id: string) { return `${this.url}/${encodeURIComponent(id)}`; }
}

const toAccount = (u: UserWire): UserAccount => ({ ...u, lastLoginUtc: u.lastLoginUtc ?? null });
