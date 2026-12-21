import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../models';
import { queryRecord } from '../paging';
import { UserAccount, UserCreate, UserCreated, UserQuery, UserUpdate } from './user.models';
import { UsersService } from './users.service';

@Injectable()
export class HttpUsersService extends UsersService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/users`;
  private readonly one = (id: string) => `${this.url}/${encodeURIComponent(id)}`;

  list(q: UserQuery): Observable<PagedResult<UserAccount>> {
    return this.http.get<PagedResult<UserAccount>>(this.url, { params: new HttpParams({ fromObject: queryRecord(q) }) });
  }
  get(id: string): Observable<UserAccount> { return this.http.get<UserAccount>(this.one(id)); }
  create(input: UserCreate): Observable<UserCreated> { return this.http.post<UserCreated>(this.url, input); }
  update(id: string, input: UserUpdate): Observable<UserAccount> { return this.http.put<UserAccount>(this.one(id), input); }
  resetPassword(id: string) { return this.http.post<{ temporaryPassword: string | null }>(`${this.one(id)}/reset-password`, null); }
}
