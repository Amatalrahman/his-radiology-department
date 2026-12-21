import { HttpErrorResponse } from '@angular/common/http';
import { Observable, map, throwError, timer } from 'rxjs';

export const MOCK_DELAY_MS = 300;

/** Same shape as a real HTTP failure, so components handle mock and HTTP errors identically. */
export function apiError(status: number, title: string, errors?: Record<string, string[]>) {
  return new HttpErrorResponse({
    status,
    statusText: title,
    error: errors ? { title, status, errors } : { title, status },
  });
}

/** Run `fn` after a short delay. A throw inside `fn` becomes an Observable error. */
export function respond<T>(fn: () => T, delayMs = MOCK_DELAY_MS): Observable<T> {
  return timer(delayMs).pipe(map(fn));
}

export function fail<T = never>(status: number, title: string): Observable<T> {
  return throwError(() => apiError(status, title));
}

/** Route a mock error's 401/403 through the same handler the HTTP interceptor uses. */
export function reportErrors<T>(source: Observable<T>, onStatus: (status: number) => void): Observable<T> {
  return new Observable<T>((sub) =>
    source.subscribe({
      next: (v) => sub.next(v),
      complete: () => sub.complete(),
      error: (e) => {
        if (e?.status) onStatus(e.status);
        sub.error(e);
      },
    }),
  );
}

export function loadJson<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    /* ignore */
  }
  return fallback();
}

export function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota exceeded or storage unavailable: mock data stays in memory only */
  }
}

/**
 * Turn an uploaded image into a small data URL so a mock photo survives a page refresh
 * (blob: URLs do not). Falls back to the raw file if the canvas is unavailable.
 */
export async function fileToThumbnail(file: File, maxSide = 320): Promise<string> {
  const original = await readAsDataUrl(file);
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return original;
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** Inline SVG placeholder photo for mock rows. */
export const fakePhoto = (color: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="${color}"/>` +
      `<circle cx="40" cy="32" r="14" fill="#fff" opacity=".85"/><ellipse cx="40" cy="74" rx="24" ry="22" fill="#fff" opacity=".85"/></svg>`,
  );

/** Deterministic Guid-shaped id for seed data (real ids are Guids from the backend). */
export const seedGuid = (group: string, n: number) =>
  `${group.padEnd(8, '0').slice(0, 8)}-0000-4000-8000-${String(n).padStart(12, '0')}`;

/**
 * Mock stand-in for foreign keys: modules register a check ("does this patient still have
 * appointments / exams?") so deleting a linked patient returns 409 in mock mode, like the real API.
 */
const linkChecks: ((patientId: string) => string | null)[] = [];
export const mockLinks = {
  register(check: (patientId: string) => string | null) {
    linkChecks.push(check);
  },
  /** First blocking reason (e.g. "2 appointments"), or null if the patient can be deleted. */
  blocking(patientId: string): string | null {
    for (const check of linkChecks) {
      const r = check(patientId);
      if (r) return r;
    }
    return null;
  },
};
