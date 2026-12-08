import { HttpErrorResponse } from '@angular/common/http';

export function normalizeHttpError(err: HttpErrorResponse): HttpErrorResponse {
  if (!err.error || typeof err.error !== 'object' || err.error instanceof Blob) return err;
  const body = { ...err.error };
  if (!body.title && typeof body.message === 'string') body.title = body.message;
  if (body.errors && typeof body.errors === 'object') {
    const errors: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(body.errors)) {
      const leaf = key.split('.').pop() || key;
      let field = leaf.charAt(0).toLowerCase() + leaf.slice(1);
      if (field === 'phoneNumber') field = 'phone';
      if (Array.isArray(value)) errors[field] = [...(errors[field] ?? []), ...value.map(String)];
    }
    body.errors = errors;
  }
  return new HttpErrorResponse({ error: body, headers: err.headers, status: err.status,
    statusText: err.statusText, url: err.url ?? undefined });
}
