import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { LoginRequest, LoginResponse, RegisterRequest, User } from '../models';
import { Role } from '../roles';
import { MOCK_DOCTOR_ID, MOCK_PATIENT_ID } from '../mock/mock-ids';
import { mockPatientStore } from '../mock/mock-patient-store';
import { apiError, respond, seedGuid } from '../mock/mock-utils';
import { AuthService } from './auth.service';

/** Same convention as the backend seeder: {role lowercase}@radiologyhis.org */
export const MOCK_PASSWORD = 'Radiology@1234';

interface MockAccount {
  user: User;
  password: string;
}

const account = (role: Role, n: number, extra: Partial<User> = {}): MockAccount => {
  const username = `${role.toLowerCase()}@radiologyhis.org`;
  return {
    password: MOCK_PASSWORD,
    user: { id: seedGuid('acc00000', n), username, fullName: `${role} Account`, role, ...extra },
  };
};

@Injectable()
export class MockAuthService extends AuthService {
  // In memory on purpose: accounts registered in mock mode last until a refresh.
  private readonly accounts: MockAccount[] = [
    account('Administrator', 1),
    account('Staff', 2),
    // doctorId / patientId are optional until M3 returns them; the mock includes them to exercise that path.
    account('Radiologist', 3, { doctorId: MOCK_DOCTOR_ID }),
    // Same person as mock doctor #5 (the ReferringPhysician in the doctor directory) and as the requester on the seeded exams, so id and name agree everywhere.
    account('ReferringPhysician', 4, { doctorId: seedGuid('doc00000', 5), fullName: 'Dr. Reem Darwish' }),
    account('Patient', 5, { patientId: MOCK_PATIENT_ID, fullName: 'Layla Ahmed' }),
  ];

  login(req: LoginRequest): Observable<LoginResponse> {
    return respond(() => {
      const name = req.username.trim().toLowerCase();
      const found = this.accounts.find((a) => a.user.username.toLowerCase() === name);
      if (!found || found.password !== req.password) {
        throw apiError(401, 'Invalid username or password.');
      }
      return this.issue(found.user);
    });
  }

  register(req: RegisterRequest): Observable<LoginResponse> {
    return respond(() => {
      const email = req.email.trim().toLowerCase();
      if (this.accounts.some((a) => a.user.username.toLowerCase() === email)) {
        throw apiError(400, 'One or more validation errors occurred.', {
          email: ['An account with this email already exists.'],
        });
      }
      const patientId = mockPatientStore.addFromRegistration(req).id;
      const user: User = {
        id: seedGuid('acc00000', 100 + this.accounts.length),
        username: email,
        fullName: req.fullName.trim(),
        role: 'Patient',
        patientId,
      };
      this.accounts.push({ user, password: req.password });
      return this.issue(user);
    });
  }

  me(): Observable<User> {
    return respond(() => {
      const u = this.user();
      if (!u) throw apiError(401, 'Not signed in.');
      return { ...u };
    });
  }

  protected serverLogout(): Observable<unknown> {
    return respond(() => null, 100);
  }

  private issue(user: User): LoginResponse {
    const res: LoginResponse = {
      token: `mock-token-${user.id}`,
      expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
      user: { ...user },
    };
    this.startSession(res);
    return res;
  }
}
