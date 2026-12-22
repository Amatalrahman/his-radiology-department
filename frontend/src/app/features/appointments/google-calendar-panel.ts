import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, exhaustMap, take, timer } from 'rxjs';
import { GoogleCalendarService } from '../../core/appointments/google-calendar.service';
import { GoogleCalendarConnection } from '../../core/appointments/scheduling.models';
import { errorMessage } from '../../core/http-errors';

@Component({
  selector: 'app-google-calendar-panel',
  templateUrl: './google-calendar-panel.html',
  styleUrl: './google-calendar-panel.css',
})
export class GoogleCalendarPanel {
  private readonly api = inject(GoogleCalendarService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly connection = signal<GoogleCalendarConnection | null>(null);
  protected readonly authorizationUrl = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    this.refresh();
    effect(onCleanup => {
      if (!this.authorizationUrl()) return;
      const polling = timer(2000, 5000).pipe(take(120), exhaustMap(() => this.api.status().pipe(
        catchError(e => { this.error.set(errorMessage(e, 'Could not refresh the connection. Try refreshing its status.')); return EMPTY; }),
      ))).subscribe({
        next: state => this.update(state),
        complete: () => {
          if (this.authorizationUrl()) { this.authorizationUrl.set(null); this.error.set('The connection attempt expired. Start again to connect Google Calendar.'); }
        },
      });
      onCleanup(() => polling.unsubscribe());
    });
  }

  protected refresh() {
    this.busy.set(true); this.error.set(null);
    this.api.status().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: state => { this.update(state); this.busy.set(false); },
      error: e => { this.busy.set(false); this.error.set(errorMessage(e, 'Could not load your Google connection.')); },
    });
  }

  protected connect() {
    this.busy.set(true); this.error.set(null); this.authorizationUrl.set(null);
    this.api.connect().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        try {
          const url = new URL(result.authorizationUrl);
          if (url.protocol !== 'https:' || url.hostname !== 'accounts.google.com') throw new Error();
          this.authorizationUrl.set(url.href);
        } catch { this.error.set('The connection could not be started. Try again.'); }
        this.busy.set(false);
      },
      error: e => { this.busy.set(false); this.error.set(errorMessage(e, 'Could not start the Google connection.')); },
    });
  }

  protected disconnect() {
    this.busy.set(true); this.error.set(null); this.authorizationUrl.set(null);
    this.api.disconnect().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.connection.update(state => state ? { ...state, connected: false, requiresReconnection: false } : state); this.busy.set(false); },
      error: e => { this.busy.set(false); this.error.set(errorMessage(e, 'Could not disconnect Google Calendar.')); },
    });
  }

  private update(state: GoogleCalendarConnection) {
    this.connection.set(state); this.error.set(null);
    if (state.connected && !state.requiresReconnection) this.authorizationUrl.set(null);
  }
}
