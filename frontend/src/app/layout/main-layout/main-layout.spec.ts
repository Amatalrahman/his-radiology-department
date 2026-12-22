import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { MainLayout } from './main-layout';

describe('profile link in the top bar', () => {
  function render(role: string | null) {
    const user = role ? { id: 'u1', fullName: 'Reem Darwish', role } : null;
    TestBed.configureTestingModule({ providers: [provideRouter([]),
      { provide: AuthService, useValue: { user: signal(user), role: () => role, can: () => false } }] });
    const fixture = TestBed.createComponent(MainLayout);
    fixture.detectChanges();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.user a'));
    return (text: string) => links.find((a) => a.textContent!.includes(text))?.getAttribute('href');
  }

  for (const role of ['Administrator', 'Staff', 'Radiologist', 'ReferringPhysician', 'Patient']) {
    it(`opens /me for ${role}`, () => {
      const href = render(role);
      expect(href('My profile')).toBe('/me');
      expect(href('Reem Darwish')).toBe('/me');
    });
  }

  it('is hidden from signed-out visitors', () => expect(render(null)('My profile')).toBeUndefined());
});
