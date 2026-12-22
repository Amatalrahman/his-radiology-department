import { Component, effect, inject, input, output, signal } from '@angular/core';
import { AuthBlobService } from '../../core/blob/auth-blob.service';

/**
 * Image that works for protected API URLs and for plain URLs (data:, blob:, assets).
 * API URLs are fetched as blobs with the Bearer token; the object URL is revoked on change/destroy.
 * Projected content (<ng-content/>) is shown while there is no image (no src, loading failed).
 */
@Component({
  selector: 'app-auth-image',
  templateUrl: './auth-image.html',
  styleUrl: './auth-image.css',
  host: {
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.display]': "size() ? 'inline-block' : 'block'",
  },
})
export class AuthImage {
  readonly src = input<string | null>(null);
  readonly alt = input('');
  /** Square size in px; leave unset to fill the parent. */
  readonly size = input<number | null>(null);
  readonly fit = input<'cover' | 'contain'>('cover');
  readonly round = input(false);
  /** Emits true when the image failed to load (e.g. 404 = nothing stored). */
  readonly failedChange = output<boolean>();
  readonly loadError = output<unknown>();

  private readonly blobs = inject(AuthBlobService);
  protected readonly url = signal<string | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    effect((onCleanup) => {
      const path = this.src();
      this.failed.set(false);
      this.url.set(null);
      if (!path) return;
      if (!this.blobs.isApiUrl(path)) {
        this.url.set(path);
        return;
      }
      let objectUrl: string | null = null;
      const sub = this.blobs.objectUrl(path).subscribe({
        next: (u) => {
          objectUrl = u;
          this.url.set(u);
        },
        error: (error) => {
          this.failed.set(true);
          this.failedChange.emit(true);
          this.loadError.emit(error);
        },
      });
      onCleanup(() => {
        sub.unsubscribe();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      });
    });
  }

  protected imageFailed() {
    this.failed.set(true); this.failedChange.emit(true);
    this.loadError.emit(new Error('The image could not be decoded.'));
  }
}
