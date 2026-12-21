import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

/** Marks a blob: URL we created ourselves as safe for an <iframe>. Never use it for URLs from user input. */
@Pipe({ name: 'safeUrl' })
export class SafeUrlPipe implements PipeTransform {
  private readonly s = inject(DomSanitizer);
  transform(url: string): SafeResourceUrl {
    return url.startsWith('blob:') ? this.s.bypassSecurityTrustResourceUrl(url) : '';
  }
}
