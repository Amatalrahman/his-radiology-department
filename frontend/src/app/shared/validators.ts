import { AbstractControl, ValidationErrors } from '@angular/forms';

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 7–15 digits, optional leading +, spaces and dashes allowed (matches the API contract)
export function phoneValidator(c: AbstractControl): ValidationErrors | null {
  const v = String(c.value ?? '').trim();
  if (!v) return null; // `required` handles empty
  if (!/^\+?[\d\s-]+$/.test(v)) return { phone: true };
  const digits = v.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15 ? null : { phone: true };
}

// yyyy-MM-dd strings compare correctly as plain strings
export function dobValidator(c: AbstractControl): ValidationErrors | null {
  const v = String(c.value ?? '');
  if (!v) return null;
  if (v > todayIso()) return { future: true };
  if (v < '1900-01-01') return { tooOld: true };
  return null;
}