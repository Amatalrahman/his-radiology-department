import { features } from '../../../core/features';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { homeFor } from '../../../core/roles';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
})
export class Login {
  protected readonly features = features;
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);

    const raw = this.form.getRawValue();
    this.auth.login({ username: raw.username.trim(), password: raw.password }).subscribe({
      next: (res) => {
        // returnUrl wins if it is a safe in-app path; otherwise go to the role's home
        const url = this.route.snapshot.queryParamMap.get('returnUrl');
        const safe = url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login');
        this.router.navigateByUrl(safe ? url : homeFor(res.user.role));
      },
      error: (err) => {
        this.error.set(err?.error?.title ?? 'Something went wrong. Try again.');
        this.loading.set(false);
      },
    });
  }
}
