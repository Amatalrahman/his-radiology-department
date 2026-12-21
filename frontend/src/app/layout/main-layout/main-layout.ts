import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { features } from '../../core/features';
import { NAV } from '../../core/nav';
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
  protected readonly menuOpen = signal(false);

  /** Items for the current visitor: public ones, plus the ones their role allows. */
  protected readonly links = computed(() =>
    NAV.filter((i) => i.enabled && !(i.hideWhen && this.auth.can(i.hideWhen)) && (i.needs ? this.auth.can(i.needs) : i.public ?? true)),
  );

  constructor() {
    // close the mobile menu after every navigation
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.menuOpen.set(false));
  }

  logout() {
    this.menuOpen.set(false);
    this.auth.logout().subscribe(() => this.router.navigateByUrl('/login'));
  }
}
