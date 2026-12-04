import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { NoticeService } from '../../core/notice.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly notices = inject(NoticeService);
  private readonly router = inject(Router);

  logout() {
    this.auth.logout().subscribe(() => this.router.navigateByUrl('/login'));
  }
}