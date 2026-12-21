import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, from, map } from 'rxjs';
import { environment } from '../../../environments/environment';

/**
 * Authenticated file access. `<img src>` and `<a href>` cannot send an Authorization header, so any
 * protected file (patient photo, scan, report, DICOM frame) is fetched through HttpClient (the
 * interceptor adds the Bearer token) and shown from an object URL.
 */
@Injectable({ providedIn: 'root' })
export class AuthBlobService {
  private readonly http = inject(HttpClient);

  /** true for URLs under apiBaseUrl (those need the token). */
  isApiUrl(url: string): boolean {
    return url.startsWith(`${environment.apiBaseUrl}/`);
  }

  fetch(url: string): Observable<Blob> {
    // data:/blob: URLs (mock mode, local previews) are not API calls and need no token
    if (!this.isApiUrl(url)) return from(window.fetch(url).then((r) => r.blob()));
    return this.http.get(url, { responseType: 'blob' });
  }

  /** Caller must URL.revokeObjectURL() the result when done. */
  objectUrl(url: string): Observable<string> {
    return this.fetch(url).pipe(map((b) => URL.createObjectURL(b)));
  }

  /** Saves the file with the browser's download behaviour. */
  download(url: string, fileName: string): Observable<void> {
    return this.fetch(url).pipe(
      map((blob) => {
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
      }),
    );
  }
}
