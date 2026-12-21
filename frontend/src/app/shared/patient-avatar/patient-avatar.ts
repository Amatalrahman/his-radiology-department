import { Component, computed, input } from '@angular/core';
import { AuthImage } from '../auth-image/auth-image';

/** Round photo with initials fallback. The photo may be a protected API URL (see AuthImage). */
@Component({
  selector: 'app-patient-avatar',
  imports: [AuthImage],
  templateUrl: './patient-avatar.html',
  styleUrl: './patient-avatar.css',
})
export class PatientAvatar {
  readonly name = input.required<string>();
  readonly photoUrl = input<string | null>(null);
  readonly size = input(40);
  protected readonly initials = computed(() =>
    this.name().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase(),
  );
}
