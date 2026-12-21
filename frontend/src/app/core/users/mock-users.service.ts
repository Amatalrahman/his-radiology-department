import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { MOCK_DOCTOR_ID, MOCK_PATIENT_ID } from '../mock/mock-ids';
import { apiError, seedGuid } from '../mock/mock-utils';
import { PagedResult } from '../models';
import { paginate } from '../paging';
import { ROLES, Role } from '../role-names';
import { UserAccount, UserCreate, UserCreated, UserQuery, UserUpdate } from './user.models';
import { UsersService } from './users.service';

const acct = (role: Role, n: number, extra: Partial<UserAccount> = {}): UserAccount => ({
  id: seedGuid('acc00000', n), email: `${role.toLowerCase()}@radiologyhis.org`, fullName: `${role} Account`, role,
  isActive: true, patientId: null, doctorId: null, createdAtUtc: new Date(Date.now() - n * 86400_000 * 9).toISOString(),
  lastLoginUtc: null, ...extra,
});

export const userStore = new JsonStore<UserAccount>('his.mock.users.v2', () => [
  acct(ROLES.Administrator, 1), acct(ROLES.Staff, 2),
  acct(ROLES.Radiologist, 3, { doctorId: MOCK_DOCTOR_ID }), acct(ROLES.ReferringPhysician, 4, { doctorId: seedGuid('doc00000', 5), fullName: 'Dr. Reem Darwish' }),
  acct(ROLES.Patient, 5, { patientId: MOCK_PATIENT_ID, fullName: 'Layla Ahmed' }),
]);

const tempPassword = () => `Tmp-${crypto.randomUUID().slice(0, 8)}!1`;

@Injectable()
export class MockUsersService extends UsersService {
  private readonly ctx = mockContext();

  list(q: UserQuery): Observable<PagedResult<UserAccount>> {
    return this.ctx.run(() => {
      this.ctx.require('users.manage');
      const term = (q.search ?? '').trim().toLowerCase();
      const rows = userStore.all()
        .filter((u) => !q.role || u.role === q.role)
        .filter((u) => !q.active || String(u.isActive) === q.active)
        .filter((u) => !term || u.fullName.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
      return paginate(rows.map((u) => ({ ...u })), q.page, q.pageSize);
    });
  }

  get(id: string): Observable<UserAccount> {
    return this.ctx.run(() => {
      this.ctx.require('users.manage');
      return { ...this.find(id) };
    });
  }

  create(input: UserCreate): Observable<UserCreated> {
    return this.ctx.run(() => {
      this.ctx.require('users.manage');
      const email = input.email.trim().toLowerCase();
      if (userStore.all().some((u) => u.email.toLowerCase() === email)) {
        throw apiError(400, 'One or more validation errors occurred.', { email: ['An account with this email already exists.'] });
      }
      const user = userStore.add({
        id: crypto.randomUUID(), email, fullName: input.fullName.trim(), role: input.role, isActive: true,
        patientId: input.patientId, doctorId: input.doctorId, createdAtUtc: new Date().toISOString(), lastLoginUtc: null,
      });
      return { user: { ...user }, temporaryPassword: tempPassword() };
    });
  }

  update(id: string, input: UserUpdate): Observable<UserAccount> {
    return this.ctx.run(() => {
      this.ctx.require('users.manage');
      const u = this.find(id);
      const self = this.ctx.auth.user()?.id === id;
      const admins = userStore.all().filter((x) => x.role === ROLES.Administrator && x.isActive);
      if (self && (!input.isActive || input.role !== ROLES.Administrator)) {
        throw apiError(409, 'You cannot deactivate your own account or remove your own Administrator role.');
      }
      if (u.role === ROLES.Administrator && admins.length === 1 && (!input.isActive || input.role !== ROLES.Administrator)) {
        throw apiError(409, 'At least one active Administrator is required.');
      }
      Object.assign(u, { fullName: input.fullName.trim(), role: input.role, isActive: input.isActive, patientId: input.patientId, doctorId: input.doctorId });
      userStore.persist();
      return { ...u };
    });
  }

  resetPassword(id: string) {
    return this.ctx.run(() => {
      this.ctx.require('users.manage');
      this.find(id);
      return { temporaryPassword: tempPassword() };
    });
  }

  private find(id: string): UserAccount {
    const u = userStore.find(id);
    if (!u) throw apiError(404, 'User not found.');
    return u;
  }
}
