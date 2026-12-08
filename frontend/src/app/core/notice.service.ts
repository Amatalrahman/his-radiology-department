import { Injectable, signal } from '@angular/core';

export type NoticeKind = 'success' | 'error' | 'info';
export interface Notice {
  message: string;
  kind: NoticeKind;
}

/** One toast at a time, shown by the main layout. */
@Injectable({ providedIn: 'root' })
export class NoticeService {
  private timer?: ReturnType<typeof setTimeout>;
  readonly notice = signal<Notice | null>(null);

  show(message: string, kind: NoticeKind = 'success') {
    clearTimeout(this.timer);
    this.notice.set({ message, kind });
    this.timer = setTimeout(() => this.notice.set(null), kind === 'error' ? 5000 : 3500);
  }

  error(message: string) {
    this.show(message, 'error');
  }

  dismiss() {
    clearTimeout(this.timer);
    this.notice.set(null);
  }
}
