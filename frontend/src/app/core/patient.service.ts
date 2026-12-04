import { Injectable } from '@angular/core';
import { Observable, map, timer } from 'rxjs';
import { PagedResult, Patient, PatientInput } from './models';

export interface PatientQuery {
  page: number;
  pageSize: number;
  search?: string;
}

const NAMES = [
  'Omar Hassan', 'Layla Ahmed', 'Youssef Ali', 'Mariam Khalil', 'Khalid Saeed', 'Nour Ibrahim',
  'Hana Mostafa', 'Ahmed Farouk', 'Salma Adel', 'Tariq Mansour', 'Reem Nasser', 'Karim Fathy',
  'Dina Samir', 'Faisal Rashid', 'Aya Mahmoud', 'Sami Haddad', 'Lina Barakat', 'Mahmoud Gamal',
  'Jana Othman', 'Zayed Al Mazrouei', 'Rania Salem', 'Hossam Eldin', 'Maha Qasim', 'Bilal Younes',
  'Yasmin Tawfik', 'Nabil Darwish', 'Farah Said', 'Ibrahim Zaki',
];
const COLORS = ['#5b8def', '#e0794f', '#4fb286', '#a06cd5'];

// Inline SVG so some mock rows have a real <img> thumbnail
const fakePhoto = (color: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="${color}"/>` +
      `<circle cx="40" cy="32" r="14" fill="#fff" opacity=".85"/><ellipse cx="40" cy="74" rx="24" ry="22" fill="#fff" opacity=".85"/></svg>`,
  );

const pad = (n: number) => String(n).padStart(2, '0');

function seed(): Patient[] {
  const now = Date.now();
  return NAMES.map((fullName, i) => {
    const id = NAMES.length - i; // newest first
    return {
      id,
      patientNumber: `RAD-${String(id).padStart(6, '0')}`,
      fullName,
      dateOfBirth: `${1955 + ((id * 7) % 50)}-${pad((id % 12) + 1)}-${pad(((id * 3) % 28) + 1)}`,
      phone: `+97150${String(1000000 + id * 7919).slice(0, 7)}`,
      email: id % 4 === 0 ? null : fullName.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.com',
      address: id % 3 === 0 ? null : 'Al Ain, UAE',
      photoUrl: id % 2 === 0 ? fakePhoto(COLORS[id % COLORS.length]) : null,
      createdAt: new Date(now - i * 3600_000).toISOString(),
    };
  });
}

@Injectable({ providedIn: 'root' })
export class PatientService {
  // MOCK: data lives in memory and resets on refresh.
  // M5 replaces list/get/update/delete with HttpClient calls, M4 replaces create.
  private patients = seed();
  private nextId = this.patients.length + 1;

  private respond<T>(fn: () => T): Observable<T> {
    return timer(300).pipe(map(fn)); // a throw inside fn becomes an Observable error
  }

  private find(id: number): Patient {
    const p = this.patients.find(x => x.id === id);
    if (!p) throw { status: 404, error: { title: 'Patient not found.' } };
    return p;
  }

  list(q: PatientQuery): Observable<PagedResult<Patient>> {
    return this.respond(() => {
      const term = (q.search ?? '').trim().toLowerCase();
      const filtered = term
        ? this.patients.filter(p =>
            [p.fullName, p.patientNumber, p.phone].some(v => v.toLowerCase().includes(term)),
          )
        : this.patients;
      const start = (q.page - 1) * q.pageSize;
      return {
        items: filtered.slice(start, start + q.pageSize).map(p => ({ ...p })),
        page: q.page,
        pageSize: q.pageSize,
        totalCount: filtered.length,
        totalPages: Math.ceil(filtered.length / q.pageSize),
      };
    });
  }

  get(id: number): Observable<Patient> {
    return this.respond(() => ({ ...this.find(id) }));
  }

  create(input: PatientInput): Observable<Patient> {
    return this.respond(() => {
      const id = this.nextId++;
      const p: Patient = {
        id,
        patientNumber: `RAD-${String(id).padStart(6, '0')}`,
        fullName: input.fullName.trim(),
        dateOfBirth: input.dateOfBirth,
        phone: input.phone,
        email: input.email || null,
        address: input.address || null,
        photoUrl: input.photo ? URL.createObjectURL(input.photo) : null,
        createdAt: new Date().toISOString(),
      };
      this.patients.unshift(p);
      return { ...p };
    });
  }

  update(id: number, input: PatientInput): Observable<Patient> {
    return this.respond(() => {
      const p = this.find(id);
      Object.assign(p, {
        fullName: input.fullName.trim(),
        dateOfBirth: input.dateOfBirth,
        phone: input.phone,
        email: input.email || null,
        address: input.address || null,
      });
      if (input.photo) p.photoUrl = URL.createObjectURL(input.photo);
      else if (input.removePhoto) p.photoUrl = null;
      return { ...p };
    });
  }

  delete(id: number): Observable<void> {
    return this.respond(() => {
      this.find(id);
      this.patients = this.patients.filter(p => p.id !== id);
    });
  }
}