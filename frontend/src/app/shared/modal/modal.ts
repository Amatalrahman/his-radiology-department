import { Component, input, output, signal } from '@angular/core';

/**
 * Generic dialog shell: <app-modal title="..." (closed)="..."> content + .modal-actions </app-modal>
 * `expandable` adds a full-screen toggle (previews). Esc leaves full screen first, a second Esc closes.
 * Projected content can size itself with `var(--preview-h)` (viewport-filling in full screen).
 */
@Component({
  selector: 'app-modal',
  template: `
    <div class="backdrop" (click)="closed.emit()">
      <div class="dialog" role="dialog" aria-modal="true" [attr.aria-label]="title()" [class.wide]="wide()" [class.full]="full()"
           (click)="$event.stopPropagation()">
        <div class="dialog-head">
          <h3>{{ title() }}</h3>
          @if (expandable()) {
            <button type="button" class="icon-btn expand" [attr.aria-pressed]="full()"
                    [attr.aria-label]="full() ? 'Exit full screen' : 'Full screen'" [title]="full() ? 'Exit full screen (Esc)' : 'Full screen'"
                    (click)="full.set(!full())">{{ full() ? '⤡' : '⤢' }}</button>
          }
          <button type="button" class="icon-btn" aria-label="Close" (click)="closed.emit()">×</button>
        </div>
        <div class="dialog-body"><ng-content /></div>
      </div>
    </div>
  `,
  styles: [`
    .backdrop { position: fixed; inset: 0; z-index: 150; display: grid; place-items: center; padding: 16px;
      background: rgba(15, 44, 84, 0.42); -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); }
    .dialog { width: 100%; max-width: 480px; max-height: 92vh; overflow: auto; background: var(--glass-strong);
      border: 1px solid var(--glass-edge); border-radius: var(--r-lg); padding: var(--s-5); box-shadow: var(--shadow-2), inset 0 0 0 1px var(--line);
      -webkit-backdrop-filter: var(--blur); backdrop-filter: var(--blur); }
    .dialog.wide { max-width: 760px; }
    .dialog-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
    .dialog.full { max-width: none; width: 100vw; height: 100dvh; max-height: none; border-radius: 0; padding: 12px 16px;
      display: flex; flex-direction: column; overflow: hidden; --preview-h: calc(100dvh - 76px); --stage-max: 1100px; --stage-h: calc(100dvh - 220px); }
    .backdrop:has(.dialog.full) { padding: 0; }
    .dialog.full .dialog-body { flex: 1; min-height: 0; overflow: auto; }
    .dialog-head { padding-bottom: var(--s-3); border-bottom: 1px solid var(--line); }
    h3 { margin: 0; flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .expand { font-size: 1.25rem; }
    .icon-btn { border: 0; background: transparent; font-size: 1.5rem; line-height: 1; cursor: pointer; color: var(--muted); }
    .dialog-body { display: grid; gap: 14px; }
  `],
  host: { '(document:keydown.escape)': 'onEscape()' },
})
export class Modal {
  readonly title = input.required<string>();
  readonly wide = input(false);
  /** Show a full-screen toggle (file and image previews). */
  readonly expandable = input(false);
  readonly closed = output<void>();
  protected readonly full = signal(false);

  protected onEscape() {
    if (this.full()) this.full.set(false);
    else this.closed.emit();
  }
}
