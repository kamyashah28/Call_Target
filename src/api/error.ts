import { HttpError } from './http';
import { getValidationErrors, type ValidationErrors } from './validation';

export interface ApiErrorInfo {
  status?: number;
  message: string;
  validation: ValidationErrors | null;
}

export function isAuthRedirectError(err: unknown): boolean {
  return err instanceof HttpError && err.status === 401 && err.redirectedToLogin === true;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function extractMessageFromData(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === 'string') return data.trim() || null;
  if (!isRecord(data)) return null;

  // FastAPI commonly returns {detail: "..."} or {detail: [...]}
  const detail = data.detail;
  if (typeof detail === 'string') return detail.trim() || null;
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((d) => (isRecord(d) && typeof d.msg === 'string' ? d.msg : null))
      .filter((m): m is string => !!m && !!m.trim())
      .map((m) => m.trim());
    if (msgs.length) return msgs.join('\n');
  }

  // Other common shapes
  if (typeof data.message === 'string') return data.message.trim() || null;
  if (typeof data.error === 'string') return data.error.trim() || null;
  if (typeof data.msg === 'string') return data.msg.trim() || null;

  return null;
}

export function getApiErrorInfo(err: unknown, fallbackMessage = 'Request failed.'): ApiErrorInfo {
  const validation = getValidationErrors(err);
  if (validation) {
    const fieldMsgs = Object.entries(validation.fieldErrors).flatMap(([field, msgs]) =>
      msgs.map((m) => `${field}: ${m}`),
    );
    const msg = [...fieldMsgs, ...validation.formErrors].join('\n').trim() || 'Validation error';
    return { status: 422, message: msg, validation };
  }

  if (err instanceof HttpError) {
    const fromData = extractMessageFromData(err.data);
    return {
      status: err.status,
      message: fromData || `Request failed (${err.status}).`,
      validation: null,
    };
  }

  if (err instanceof Error) {
    const msg = err.message?.trim();
    return { message: msg || fallbackMessage, validation: null };
  }

  return { message: fallbackMessage, validation: null };
}

