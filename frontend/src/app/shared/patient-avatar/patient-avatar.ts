import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-patient-avatar',
  templateUrl: './patient-avatar.html',
  styleUrl: './patient-avatar.css',
})
export class PatientAvatar {
  readonly name = input.required<string>();
  readonly photoUrl = input<string | null>(null);
  readonly size = input(40);
  private readonly http = inject(HttpClient);
  protected readonly src = signal<string | null>(null);
  protected readonly failed = signal(false);
  protected readonly initials = computed(() =>
    this.name().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(),
  );

  constructor() {
    effect(onCleanup => {
      const path = this.photoUrl();
      this.failed.set(false);
      this.src.set(null);
      if (!path) return;
      const prefix = `${environment.apiBaseUrl}/patients/`;
      const id = path.startsWith(prefix) && path.endsWith('/photo')
        ? path.slice(prefix.length, -'/photo'.length) : '';
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        // Local preview or mock doctor/patient image; no bearer header is attached.
        if (!path.startsWith(prefix)) this.src.set(path);
        return;
      }
      let objectUrl: string | null = null;
      const sub = this.http.get(path, { responseType: 'blob' }).subscribe({
        next: blob => {
          objectUrl = URL.createObjectURL(blob);
          this.src.set(objectUrl);
        },
        error: () => this.failed.set(true), // 404 = no photo; global interceptor handles 401/403
      });
      onCleanup(() => {
        sub.unsubscribe();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      });
    });
  }
}
