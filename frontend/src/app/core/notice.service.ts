import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NoticeService {
  private timer?: ReturnType<typeof setTimeout>;
  readonly message = signal<string | null>(null);

  show(msg: string) {
    clearTimeout(this.timer);
    this.message.set(msg);
    this.timer = setTimeout(() => this.message.set(null), 3500);
  }
}