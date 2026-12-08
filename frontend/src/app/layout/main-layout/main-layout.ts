import { features } from '../../core/features';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { NoticeService } from '../../core/notice.service';
import { homeFor } from '../../core/roles';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
})
export class MainLayout {
  protected readonly features = features;
  protected readonly auth = inject(AuthService);
  protected readonly notices = inject(NoticeService);
  private readonly router = inject(Router);

  protected readonly year = new Date().getFullYear();
  protected readonly home = computed(() => homeFor(this.auth.role()));

  logout() {
    this.auth.logout().subscribe(() => this.router.navigateByUrl('/login'));
  }
}
