import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { homeFor } from '../../../core/roles';

@Component({
  selector: 'app-forbidden',
  imports: [RouterLink],
  template: `
    <div class="card card-narrow">
      <h1>Access denied</h1>
      <p class="muted">Your account does not have permission to open this page.</p>
      <a [routerLink]="auth.isLoggedIn() ? home() : '/login'" class="btn">
        {{ auth.isLoggedIn() ? 'Go to my area' : 'Sign in' }}
      </a>
    </div>
  `,
})
export class Forbidden {
  protected readonly auth = inject(AuthService);
  protected readonly home = () => homeFor(this.auth.role());
}
