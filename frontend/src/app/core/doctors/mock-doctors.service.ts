import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { apiError, fakePhoto, respond, seedGuid } from '../mock/mock-utils';
import { Doctor } from '../models';
import { DoctorsService } from './doctors.service';

const DOCTORS: Doctor[] = [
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
    bio: 'Performs and reports mammography, breast ultrasound and breast MRI, and guides patients through follow-up imaging.',
  },
  {
    fullName: 'Dr. Tariq Younes',
    specialty: 'Musculoskeletal Radiology',
    yearsOfExperience: 12,
    bio: 'Specialises in joint, sports-injury and bone imaging with MRI, ultrasound and X-ray.',
  },
  {
    fullName: 'Dr. Reem Darwish',
    specialty: 'Pediatric Radiology',
    yearsOfExperience: 8,
    bio: 'Provides child-friendly imaging with low-dose protocols, and explains each step to children and their parents.',
  },
  {
    fullName: 'Dr. Faisal Barakat',
    specialty: 'Interventional Radiology',
    yearsOfExperience: 16,
    bio: 'Carries out image-guided procedures such as biopsies and drainage, and advises on minimally invasive options.',
  },
].map((d, i) => ({
  ...d,
  id: seedGuid('doc00000', i + 1),
  photoUrl: i % 3 === 2 ? null : fakePhoto(['#5b8def', '#4fb286', '#a06cd5', '#e0794f'][i % 4]),
  email: `${d.fullName.toLowerCase().replace(/^dr\.\s*/, '').replace(/[^a-z]+/g, '.')}@radiologyhis.org`,
}));

@Injectable()
export class MockDoctorsService extends DoctorsService {
  list(): Observable<Doctor[]> {
    return respond(() => DOCTORS.map((d) => ({ ...d })));
  }

  get(id: string): Observable<Doctor> {
    return respond(() => {
      const d = DOCTORS.find((x) => x.id === id);
      if (!d) throw apiError(404, 'Doctor not found.');
      return { ...d };
    });
  }
}
