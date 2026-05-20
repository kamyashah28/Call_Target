import type { HTTPValidationError, ValidationErrorDetail } from '../types';
import { HttpError } from './http';

export type FieldErrors = Record<string, string[]>;

/** Basic email shape: local@domain.tld (aligned with common UX checks, not full RFC). */
const EMAIL_ADDRESS_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email: string): boolean {
  return EMAIL_ADDRESS_PATTERN.test(email.trim());
}

/** Returns an error message if any segment is not a valid email; empty input is valid (use for optional fields). */
export function validateCommaSeparatedEmails(label: string, raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const p of parts) {
    if (!isValidEmailAddress(p)) {
      return `${label} must be comma-separated valid email addresses.`;
    }
  }
  return null;
}

export function validateMailRoutingList(label: string, raw: string): string | null {
  const parts = raw
    .split(/[\n\r,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const p of parts) {
    if (!isValidEmailAddress(p)) {
      const preview = p.length > 40 ? `${p.slice(0, 37)}…` : p;
      return `${label}: "${preview}" is not valid. Enter a valid email address (for example name@example.com).`;
    }
  }
  return null;
}

export interface ValidationErrors {
  fieldErrors: FieldErrors;
  formErrors: string[];
}

function isHTTPValidationError(data: unknown): data is HTTPValidationError {
  return (
    !!data &&
    typeof data === 'object' &&
    Array.isArray((data as any).detail)
  );
}

function locToField(loc: ValidationErrorDetail['loc']): string | null {
  // FastAPI usually: ["body", "fieldName"] or ["path", "item_id"] etc.
  const parts = loc.filter((p) => p !== 'body' && p !== 'query' && p !== 'path');
  if (parts.length === 0) return null;
  return parts.map(String).join('.');
}

export function getValidationErrors(err: unknown): ValidationErrors | null {
  if (!(err instanceof HttpError)) return null;
  if (err.status !== 422) return null;
  if (!isHTTPValidationError(err.data)) return null;

  const fieldErrors: FieldErrors = {};
  const formErrors: string[] = [];

  for (const d of err.data.detail) {
    const field = locToField(d.loc);
    if (!field) {
      formErrors.push(d.msg);
      continue;
    }
    fieldErrors[field] = fieldErrors[field] ? [...fieldErrors[field], d.msg] : [d.msg];
  }

  return { fieldErrors, formErrors };
}

