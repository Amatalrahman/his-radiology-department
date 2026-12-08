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

/** Password policy from the API contract: 8+ chars with upper, lower, digit and a symbol. */
export function passwordValidator(c: AbstractControl): ValidationErrors | null {
  const v = String(c.value ?? '');
  if (!v) return null; // `required` handles empty
  const errors: ValidationErrors = {};
  if (v.length < 8) errors['minlength'] = true;
  if (!/[a-z]/.test(v)) errors['lower'] = true;
  if (!/[A-Z]/.test(v)) errors['upper'] = true;
  if (!/\d/.test(v)) errors['digit'] = true;
  if (!/[^A-Za-z0-9]/.test(v)) errors['symbol'] = true;
  return Object.keys(errors).length ? errors : null;
}

/** Group validator: `confirmPassword` must equal `password`. Error is set on the group. */
export function passwordsMatch(g: AbstractControl): ValidationErrors | null {
  const a = g.get('password')?.value;
  const b = g.get('confirmPassword')?.value;
  return a && b && a !== b ? { mismatch: true } : null;
}

/** Turn the first error on a control into a message, using a per-field message map. */
export function firstMessage(
  control: AbstractControl,
  messages: Record<string, string>,
): string | null {
  const key = control.errors ? Object.keys(control.errors)[0] : undefined;
  return key ? (messages[key] ?? 'Invalid value.') : null;
}
