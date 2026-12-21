import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PagedResult } from '../models';
import { UserAccount, UserCreate, UserCreated, UserQuery, UserUpdate } from './user.models';

/** Administrator user management: /api/users (Administrator only). */
@Injectable()
export abstract class UsersService {
  abstract list(q: UserQuery): Observable<PagedResult<UserAccount>>;
  abstract get(id: string): Observable<UserAccount>;
  abstract create(input: UserCreate): Observable<UserCreated>;
  abstract update(id: string, input: UserUpdate): Observable<UserAccount>;
  abstract resetPassword(id: string): Observable<{ temporaryPassword: string | null }>;
}
