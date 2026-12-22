import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { PagedResult } from '../models';
import { UserAccount, UserCreate, UserCreated, UserQuery, UserUpdate } from './user.models';
import { UsersService } from './users.service';

/** No user administration routes exist in the current API. */
@Injectable()
export class HttpUsersService extends UsersService {
  private unavailable<T>(): Observable<T> {
    return throwError(() => ({ status: 501, error: { detail: 'User administration is not available on this server.' } }));
  }
  list(_query: UserQuery): Observable<PagedResult<UserAccount>> { return this.unavailable(); }
  get(_id: string): Observable<UserAccount> { return this.unavailable(); }
  create(_input: UserCreate): Observable<UserCreated> { return this.unavailable(); }
  update(_id: string, _input: UserUpdate): Observable<UserAccount> { return this.unavailable(); }
  resetPassword(_id: string): Observable<{ temporaryPassword: string | null }> { return this.unavailable(); }
}
