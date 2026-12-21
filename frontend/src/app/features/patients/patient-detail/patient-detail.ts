import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Patient } from '../../../core/models';
import { PatientsService } from '../../../core/patients/patients.service';
import { features } from '../../../core/features';
import { CairoDatePipe } from '../../../shared/cairo-date.pipe';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';
import { DicomPanel } from '../../files/dicom-panel';
import { FilesPanel } from '../../files/files-panel';
import { PatientHistoryPanel } from '../../profiles/patient-history-panel';
import { PatientAppointmentsPanel, PatientExamsPanel } from '../../profiles/patient-activity-panels';
import { PatientImagingHistory, PatientVisits } from '../../profiles/patient-history-sections';
import { PatientProfilePanel } from '../../profiles/patient-profile-panel';

type Tab = 'overview' | 'history' | 'appointments' | 'exams' | 'files';

/** Read-only view of one patient. Everyone who can open the list can open this. */
@Component({
  selector: 'app-patient-detail',
  imports: [CairoDatePipe, RouterLink, PatientAvatar, PatientProfilePanel, PatientHistoryPanel, PatientAppointmentsPanel, PatientExamsPanel, FilesPanel, DicomPanel, PatientImagingHistory, PatientVisits],
  templateUrl: './patient-detail.html',
  styleUrl: './patient-detail.css',
})
export class PatientDetail {
  private readonly api = inject(PatientsService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly auth = inject(AuthService);

  protected readonly tab = signal<Tab>('overview');
  /** Tabs follow the modules that are on in this build and the viewer's capabilities. */
  protected readonly showImaging = computed(() => features.exams && this.auth.can('exams.view'));
  protected readonly showVisits = computed(() => features.appointments && this.auth.can('appointments.view'));
  protected readonly tabs = computed<{ id: Tab; label: string }[]>(() => [
    { id: 'overview' as Tab, label: 'Overview' },
    ...(features.profiles && this.auth.can('profiles.view') ? [{ id: 'history' as Tab, label: 'Medical profile & history' }] : []),
    ...(features.appointments && this.auth.can('appointments.view') ? [{ id: 'appointments' as Tab, label: 'Appointments' }] : []),
    ...(features.exams && this.auth.can('exams.view') ? [{ id: 'exams' as Tab, label: 'Exams' }] : []),
    ...(features.files && this.auth.can('files.view') ? [{ id: 'files' as Tab, label: 'Files & imaging' }] : []),
  ]);
  protected readonly patient = signal<Patient | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.get(this.id).subscribe({
      next: (p) => {
        this.patient.set(p);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (err?.status === 404) this.notFound.set(true);
        else if (err?.status !== 401 && err?.status !== 403) this.error.set('Could not load the patient. Try again.');
      },
    });
  }
}
