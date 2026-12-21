import { Injectable, inject } from '@angular/core';
import { Observable, from, switchMap } from 'rxjs';
import { ApiErrorHandler } from '../api-error.handler';
import { AuthService } from '../auth/auth.service';
import { apiError, fakePhoto, fileToThumbnail, loadJson, reportErrors, respond, saveJson, seedGuid } from '../mock/mock-utils';
import { Doctor, DoctorInput } from '../models';
import type { Role } from '../roles';
import { DoctorsService } from './doctors.service';

const KEY = 'his.mock.doctors.v3';

/** Seed positions (0-based) that are referring physicians; the mock ReferringPhysician account is #5 (index 4). */
const REFERRING = new Set([4, 6, 7, 8, 9]);

const SEED: Doctor[] = [
  {
    fullName: 'Dr. Amira Haddad',
    specialty: 'Diagnostic Radiology',
    yearsOfExperience: 14,
    bio: 'Leads general diagnostic imaging, with a focus on chest and abdominal CT. Reviews complex cases with referring physicians and supervises the reporting team.',
  },
  {
    fullName: 'Dr. Karim Mansour',
    specialty: 'Neuroradiology',
    yearsOfExperience: 11,
    bio: 'Reports brain and spine MRI and CT, including stroke imaging. Works closely with neurology and neurosurgery colleagues.',
  },
  {
    fullName: 'Dr. Salma Rashid',
    specialty: 'Breast Imaging',
    yearsOfExperience: 9,
    bio: 'Reports breast ultrasound and breast MRI, and guides patients through follow-up imaging.',
  },
  {
    fullName: 'Dr. Tariq Younes',
    specialty: 'Musculoskeletal Radiology',
    yearsOfExperience: 12,
    bio: 'Specialises in joint, sports-injury and bone imaging with MRI, ultrasound and X-ray.',
  },
  {
    fullName: 'Dr. Reem Darwish',
    specialty: 'Internal Medicine',
    yearsOfExperience: 8,
    bio: 'Internal medicine physician who refers patients for imaging, follows up on their reports and coordinates care with the radiology team.',
  },
  {
    fullName: 'Dr. Faisal Barakat',
    specialty: 'Interventional Radiology',
    yearsOfExperience: 16,
    bio: 'Carries out minimally invasive procedures and advises on treatment options.',
  },
  {
    fullName: 'Dr. Hossam Fathy',
    specialty: 'Orthopedic Surgery',
    yearsOfExperience: 15,
    bio: 'Orthopedic surgeon treating joint and sports injuries. Requests MRI, CT and X-ray to plan surgery and track recovery.',
  },
  {
    fullName: 'Dr. Nadia Karam',
    specialty: 'Medical Oncology',
    yearsOfExperience: 13,
    bio: 'Oncologist who orders staging and follow-up scans and reviews the findings with the tumour board.',
  },
  {
    fullName: 'Dr. Samir Aziz',
    specialty: 'Neurology',
    yearsOfExperience: 10,
    bio: 'Neurologist who refers patients for brain and spine imaging, including stroke and headache work-ups.',
  },
  {
    fullName: 'Dr. Laila Mourad',
    specialty: 'Pediatrics',
    yearsOfExperience: 7,
    bio: 'Pediatrician who refers children for low-dose imaging and explains each step to the family.',
  },
].map((d, i) => ({
  ...d,
  role: (REFERRING.has(i) ? 'ReferringPhysician' : 'Radiologist') as Role,
  id: seedGuid('doc00000', i + 1),
  photoUrl: i % 3 === 2 ? null : fakePhoto(['#5b8def', '#4fb286', '#a06cd5', '#e0794f'][i % 4]),
  email: `${d.fullName.toLowerCase().replace(/^dr\.\s*/, '').replace(/[^a-z]+/g, '.')}@radiologyhis.org`,
}));


@Injectable()
export class MockDoctorsService extends DoctorsService {
  private readonly auth = inject(AuthService);
  private readonly errors = inject(ApiErrorHandler);
  // Persisted so admin changes survive a refresh (photos are small data URLs).
  private rows: Doctor[] = loadJson<Doctor[]>(KEY, () => SEED);

  list(): Observable<Doctor[]> {
    return respond(() => [...this.rows].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((d) => this.view(d)));
  }

  get(id: string): Observable<Doctor> {
    return respond(() => this.view(this.find(id)));
  }

  create(input: DoctorInput): Observable<Doctor> {
    return this.runAsync(async () => {
      this.requireAdmin();
      this.checkEmail(input.email);
      const d: Doctor = {
        id: crypto.randomUUID(),
        fullName: input.fullName.trim(),
        specialty: input.specialty.trim(),
        bio: input.bio.trim(),
        yearsOfExperience: input.yearsOfExperience,
        email: input.email.trim(),
        role: input.role,
        photoUrl: input.photo ? await fileToThumbnail(input.photo) : null,
      };
      this.rows = [d, ...this.rows];
      this.persist();
      return this.view(d);
    });
  }

  update(id: string, input: DoctorInput): Observable<Doctor> {
    return this.runAsync(async () => {
      this.requireAdmin();
      const d = this.find(id);
      this.checkEmail(input.email, id);
      let photoUrl = d.photoUrl;
      if (input.photo) photoUrl = await fileToThumbnail(input.photo);
      else if (input.removePhoto) photoUrl = null;
      Object.assign(d, {
        fullName: input.fullName.trim(),
        specialty: input.specialty.trim(),
        bio: input.bio.trim(),
        yearsOfExperience: input.yearsOfExperience,
        email: input.email.trim(),
        role: input.role,
        photoUrl,
      });
      this.persist();
      return this.view(d);
    });
  }

  delete(id: string): Observable<void> {
    return this.run(() => {
      this.requireAdmin();
      this.find(id);
      this.rows = this.rows.filter((d) => d.id !== id);
      this.persist();
    });
  }

  // ---- helpers ----

  /** Same rule as the real API: `role` is visible to Administrators only; the public `kind` goes to everyone. */
  private view(d: Doctor): Doctor {
    const copy = { ...d };
    copy.kind = d.role === 'Radiologist' ? 'Radiologist' : d.role === 'ReferringPhysician' ? 'ReferringPhysician' : null;
    if (!this.auth.canManageDoctors()) delete copy.role;
    return copy;
  }

  private find(id: string): Doctor {
    const d = this.rows.find((x) => x.id === id);
    if (!d) throw apiError(404, 'Doctor not found.');
    return d;
  }

  private checkEmail(email: string, ownId?: string) {
    const taken = this.rows.some((d) => d.id !== ownId && d.email?.toLowerCase() === email.trim().toLowerCase());
    if (taken) {
      throw apiError(400, 'One or more validation errors occurred.', {
        email: ['A doctor with this email already exists.'],
      });
    }
  }

  private requireAdmin() {
    if (!this.auth.isLoggedIn()) throw apiError(401, 'Unauthorized');
    if (!this.auth.canManageDoctors()) throw apiError(403, 'Forbidden');
  }

  private persist() {
    saveJson(KEY, this.rows);
  }

  private run<T>(fn: () => T): Observable<T> {
    return reportErrors(respond(fn), (s) => this.errors.handle(s));
  }

  private runAsync<T>(fn: () => Promise<T>): Observable<T> {
    return reportErrors(respond(() => null).pipe(switchMap(() => from(fn()))), (s) => this.errors.handle(s));
  }
}
