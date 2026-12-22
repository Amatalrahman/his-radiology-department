import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { features } from '../../core/features';
import { HttpUsersService } from '../../core/users/http-users.service';
import { UsersService } from '../../core/users/users.service';
import { UserList } from './user-list';

describe('user accounts page against the real API', () => {
  let http: HttpTestingController;
  const url = `${environment.apiBaseUrl}/users`;
  const staff = { id: 'u1', email: 'mona@his.local', fullName: 'Mona Adel', role: 'Staff', isActive: true, patientId: null, doctorId: null, createdAtUtc: '2026-12-01T00:00:00Z' };
  const page = (items: unknown[]) => ({ items, page: 1, pageSize: 10, totalCount: items.length, totalPages: 1 });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: UsersService, useClass: HttpUsersService }, { provide: AuthService, useValue: { user: () => ({ id: 'admin' }) } }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open() {
    const fixture = TestBed.createComponent(UserList);
    fixture.detectChanges();
    const list = http.expectOne((r) => r.url === url);
    expect(list.request.params.get('page')).toBe('1');
    expect(list.request.params.has('role')).toBe(false);
    list.flush(page([staff]));
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function type(el: HTMLElement, selector: string, value: string) {
    const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
  }

  it('is reachable in http mode', () => expect(features.users).toBe(true));

  it('adds a staff account and shows its temporary password once', () => {
    const { fixture, el } = open();
    expect(el.textContent).toContain('Mona Adel');

    el.querySelector<HTMLButtonElement>('.page-head .btn')!.click();
    fixture.detectChanges();
    const role = el.querySelector<HTMLSelectElement>('form select[name="role"]')!;
    expect(role.value).toBe('Staff');
    expect(Array.from(role.options, (o) => o.value)).toEqual(['Radiologist', 'ReferringPhysician', 'Staff', 'Administrator', 'Patient']);
    expect(el.textContent).not.toContain('[object Object]');

    type(el, 'form input[name="fullName"]', 'Sara Nabil');
    type(el, 'form input[name="email"]', 'sara@his.local');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    const create = http.expectOne({ method: 'POST', url });
    expect(create.request.body).toEqual({ fullName: 'Sara Nabil', email: 'sara@his.local', role: 'Staff', patientId: null, doctorId: null });
    create.flush({ user: { ...staff, id: 'u2', email: 'sara@his.local' }, temporaryPassword: 'Temp-pass1!' });
    fixture.detectChanges();
    http.expectOne((r) => r.url === url && r.method === 'GET').flush(page([staff]));
    fixture.detectChanges();
    expect(el.textContent).toContain('Temp-pass1!');
  });

  it('shows a validation error from the API beside its field', () => {
    const { fixture, el } = open();
    el.querySelector<HTMLButtonElement>('.page-head .btn')!.click();
    fixture.detectChanges();
    type(el, 'form input[name="fullName"]', 'Sara Nabil');
    type(el, 'form input[name="email"]', 'mona@his.local');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'POST', url }).flush({ title: 'One or more validation errors occurred.', errors: { email: ['This email is already taken.'] } },
      { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(el.querySelector('form')!.textContent).toContain('This email is already taken.');
  });
});
