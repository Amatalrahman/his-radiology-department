import { Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'app-patient-avatar',
  templateUrl: './patient-avatar.html',
  styleUrl: './patient-avatar.css',
})
export class PatientAvatar {
  readonly name = input.required<string>();
  readonly photoUrl = input<string | null>(null);
  readonly size = input(40);

  protected readonly failed = signal(false);
  protected readonly initials = computed(() =>
    this.name().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(),
  );
}