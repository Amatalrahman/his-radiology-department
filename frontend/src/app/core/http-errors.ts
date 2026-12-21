import { HttpErrorResponse } from '@angular/common/http';

/** Backend field names that differ from our form control names. */
const FIELD_ALIASES: Record<string, string> = { phoneNumber: 'phone' };

/**
 * Makes every backend error look the same to components:
 *  - `{ message }` and ProblemDetails `detail` become `title` when no title is present
 *  - validation keys: `$.FullName` / `FullName` -> `fullName` (and aliases such as phoneNumber -> phone)
 */
export function normalizeHttpError(err: HttpErrorResponse): HttpErrorResponse {
  if (!err.error || typeof err.error !== 'object' || err.error instanceof Blob) return err;
  const body = { ...err.error };
  if (!body.title && typeof body.message === 'string') body.title = body.message;
  if (!body.title && typeof body.detail === 'string') body.title = body.detail;
  if (body.errors && typeof body.errors === 'object') {
    const errors: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(body.errors)) {
      const leaf = key.split('.').pop() || key;
      const lowered = leaf.charAt(0).toLowerCase() + leaf.slice(1);
      const field = FIELD_ALIASES[lowered] ?? lowered;
      if (Array.isArray(value)) errors[field] = [...(errors[field] ?? []), ...value.map(String)];
    }
    body.errors = errors;
  }
  return new HttpErrorResponse({ error: body, headers: err.headers, status: err.status,
    statusText: err.statusText, url: err.url ?? undefined });
}

export const isHttpError = (e: unknown): e is HttpErrorResponse => e instanceof HttpErrorResponse;
export const statusOf = (e: unknown): number | null => (isHttpError(e) ? e.status : null);
export const isConflict = (e: unknown) => statusOf(e) === 409;
export const isNotFound = (e: unknown) => statusOf(e) === 404;

/** Specific text from the API (`detail` first, then `title`), or null. */
export function serverMessage(e: unknown): string | null {
  if (!isHttpError(e) || !e.error || typeof e.error !== 'object' || e.error instanceof Blob) return null;
  const b = e.error as { detail?: unknown; title?: unknown; message?: unknown };
  for (const v of [b.detail, b.title, b.message]) if (typeof v === 'string' && v.trim()) return v.trim();
  return null;
}

/** Field-level validation messages from a 400 response (empty object otherwise). */
export function fieldErrors(e: unknown): Record<string, string[]> {
  if (!isHttpError(e) || e.status !== 400 || !e.error || typeof e.error !== 'object') return {};
  const errs = (e.error as { errors?: unknown }).errors;
  return errs && typeof errs === 'object' ? (errs as Record<string, string[]>) : {};
}

/**
 * One user-facing sentence for any failed request. 401/403 are handled globally (sign-out / toast),
 * so they only return the fallback here.
 */
export function errorMessage(e: unknown, fallback: string): string {
  const status = statusOf(e);
  if (status === 0) return 'Cannot reach the server. Check your connection and try again.';
  if (status === 413) return 'The file is too large for the server.';
  if (status !== null && status >= 500) return 'The server had a problem. Please try again in a moment.';
  if (status === 409) return serverMessage(e) ?? 'This conflicts with existing data. Refresh and try again.';
  if (status === 400 || status === 404 || status === 422) return serverMessage(e) ?? fallback;
  return fallback;
}

/** Same as errorMessage, but a 409 without a message from the API gets `conflictFallback`. */
export function conflictAwareMessage(e: unknown, fallback: string, conflictFallback: string): string {
  return isConflict(e) ? (serverMessage(e) ?? conflictFallback) : errorMessage(e, fallback);
}
