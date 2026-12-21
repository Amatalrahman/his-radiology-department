import { isRadiologist } from '../../core/doctors/doctor-kind';
import { features } from '../../core/features';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { homeFor } from '../../core/roles';
import { HERO_BACKGROUND, doctorPhoto, modalityBackground } from '../../core/images';
import { PatientAvatar } from '../../shared/patient-avatar/patient-avatar';

@Component({
  selector: 'app-home',
  imports: [RouterLink, PatientAvatar],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly features = features;
  protected readonly auth = inject(AuthService);
  private readonly doctorsApi = inject(DoctorsService);

  protected readonly heroBg = HERO_BACKGROUND;
  protected readonly modalityBg = modalityBackground;
  protected readonly photo = doctorPhoto;
  protected readonly home = () => homeFor(this.auth.role());
  protected readonly failed = signal(false);

  protected readonly services = [
    { name: 'X-ray', meta: 'Low-dose · Digital', text: 'Fast, low-dose imaging of bones, chest and more.' },
    { name: 'CT scan', meta: 'Multi-slice', text: 'Detailed cross-sectional images for diagnosis and follow-up.' },
    { name: 'MRI', meta: 'Soft-tissue', text: 'Soft-tissue imaging of the brain, spine, joints and organs.' },
    { name: 'Ultrasound', meta: 'Real-time', text: 'Radiation-free imaging, including pregnancy and abdominal scans.' },
  ];

  /** First three doctors as a preview; null while loading. */
  protected readonly featured = toSignal(
    (features.doctors ? this.doctorsApi.list() : of([])).pipe(
      map((d) => [...d.filter(isRadiologist), ...d.filter((x) => !isRadiologist(x))].slice(0, 3)),
      catchError(() => {
        this.failed.set(true);
        return of([]);
      }),
    ),
    { initialValue: null },
  );
}
