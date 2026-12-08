import { Patient, PatientInput, RegisterRequest } from '../models';
import { fakePhoto, loadJson, saveJson, seedGuid } from './mock-utils';

const KEY = 'his.mock.patients.v2';

const NAMES = [
  'Omar Hassan', 'Layla Ahmed', 'Youssef Ali', 'Mariam Khalil', 'Khalid Saeed', 'Nour Ibrahim',
  'Hana Mostafa', 'Ahmed Farouk', 'Salma Adel', 'Tariq Mansour', 'Reem Nasser', 'Karim Fathy',
  'Dina Samir', 'Faisal Rashid', 'Aya Mahmoud', 'Sami Haddad', 'Lina Barakat', 'Mahmoud Gamal',
  'Jana Othman', 'Zayed Al Mazrouei', 'Rania Salem', 'Hossam Eldin', 'Maha Qasim', 'Bilal Younes',
  'Yasmin Tawfik', 'Nabil Darwish', 'Farah Said', 'Ibrahim Zaki',
];
const FEMALE = new Set([
  'Layla Ahmed', 'Mariam Khalil', 'Nour Ibrahim', 'Hana Mostafa', 'Salma Adel', 'Reem Nasser',
  'Dina Samir', 'Aya Mahmoud', 'Lina Barakat', 'Jana Othman', 'Rania Salem', 'Maha Qasim',
  'Yasmin Tawfik', 'Farah Said',
]);
const COLORS = ['#5b8def', '#e0794f', '#4fb286', '#a06cd5'];
const pad = (n: number) => String(n).padStart(2, '0');

function seed(): Patient[] {
  const now = Date.now();
  return NAMES.map((fullName, i) => {
    const n = i + 1;
    return {
      id: seedGuid('pat00000', n),
      fullName,
      dateOfBirth: `${1955 + ((n * 7) % 50)}-${pad((n % 12) + 1)}-${pad(((n * 3) % 28) + 1)}`,
      gender: FEMALE.has(fullName) ? 'Female' : 'Male',
      phone: `+97150${String(1000000 + n * 7919).slice(0, 7)}`,
      email: n % 4 === 0 ? null : fullName.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.com',
      address: n % 3 === 0 ? null : 'Al Ain, UAE',
      photoUrl: n % 2 === 0 ? fakePhoto(COLORS[n % COLORS.length]) : null,
      createdAt: new Date(now - i * 3600_000).toISOString(), // first = newest
      updatedAt: null,
    } satisfies Patient;
  });
}

/**
 * In-memory patient table shared by the mock services, mirrored to localStorage so mock
 * data (including uploaded photos, stored as small data URLs) survives a page refresh.
 */
class MockPatientStore {
  private rows: Patient[] = loadJson<Patient[]>(KEY, seed);

  all(): Patient[] {
    return this.rows;
  }

  find(id: string): Patient | undefined {
    return this.rows.find((p) => p.id === id);
  }

  add(input: PatientInput, photoUrl: string | null): Patient {
    const p: Patient = {
      id: crypto.randomUUID(),
      fullName: input.fullName.trim(),
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
      phone: input.phone,
      email: input.email || null,
      address: input.address || null,
      photoUrl,
      createdAt: new Date().toISOString(),
      updatedAt: null,
    };
    this.rows = [p, ...this.rows];
    this.persist();
    return p;
  }

  addFromRegistration(r: RegisterRequest): Patient {
    return this.add(
      {
        fullName: r.fullName,
        dateOfBirth: r.dateOfBirth,
        gender: r.gender,
        phone: r.phone,
        email: r.email,
        address: null,
        photo: null,
      },
      null,
    );
  }

  update(id: string, input: PatientInput, photoUrl: string | null | undefined): Patient | undefined {
    const p = this.find(id);
    if (!p) return undefined;
    Object.assign(p, {
      fullName: input.fullName.trim(),
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
      phone: input.phone,
      email: input.email || null,
      address: input.address || null,
      updatedAt: new Date().toISOString(),
    });
    if (photoUrl !== undefined) p.photoUrl = photoUrl; // undefined = keep current
    this.persist();
    return p;
  }

  remove(id: string) {
    this.rows = this.rows.filter((p) => p.id !== id);
    this.persist();
  }

  private persist() {
    saveJson(KEY, this.rows);
  }
}

export const mockPatientStore = new MockPatientStore();
