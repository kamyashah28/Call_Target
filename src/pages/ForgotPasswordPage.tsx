import React from 'react';
import { useNavigate } from 'react-router-dom';
import { HttpError } from '../api/http';
import { getApiErrorInfo } from '../api/error';
import type { FieldErrors } from '../api/validation';
import { getValidationErrors } from '../api/validation';
import { requestForgotPasswordEmail } from '../auth';
import { Spinner } from '../components/ui/Spinner';

interface ForgotPasswordPageProps {
  showToast: (message: string, type?: 'success' | 'error') => void;
}

function normalizeAuthFieldErrors(input: FieldErrors): FieldErrors {
  const next: FieldErrors = {};
  for (const [rawKey, messages] of Object.entries(input)) {
    const key = rawKey.toLowerCase();
    if (key === 'email' || key.endsWith('.email')) {
      next.email = [...(next.email ?? []), ...messages];
      continue;
    }
  }
  return next;
}

export const ForgotPasswordPage = ({ showToast }: ForgotPasswordPageProps) => {
  const navigate = useNavigate();
  const [email, setEmail] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const getFieldError = (field: keyof FieldErrors): string | null => {
    const messages = fieldErrors[field];
    if (!messages?.length) return null;
    return messages[0];
  };

  const validateClientForm = (): FieldErrors => {
    const nextErrors: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) nextErrors.email = ['Email is required.'];
    return nextErrors;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFieldErrors({});

    const clientErrors = validateClientForm();
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await requestForgotPasswordEmail(email.trim());
      showToast('Reset link sent to your email (if the account exists).', 'success');
      setEmail('');
    } catch (err) {
      const v = getValidationErrors(err);
      if (v) {
        const normalized = normalizeAuthFieldErrors(v.fieldErrors);
        setFieldErrors(normalized);
        const msg = v.formErrors.join('\n').trim();
        if (msg) showToast(msg, 'error');
        return;
      }
      if (err instanceof HttpError) {
        const apiMessage = (getApiErrorInfo(err).message ?? '').trim();
        if (apiMessage) showToast(apiMessage, 'error');
        return;
      }
      if (err instanceof Error && err.message?.trim()) {
        showToast(err.message.trim(), 'error');
        return;
      }
      showToast('Request failed.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="space-y-1">
          <h1 className="section-title">Forgot password</h1>
          <p className="section-subtitle">We&apos;ll email you a link to set a new password.</p>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1">
            <label className="form-label">Email</label>
            <input
              type="email"
              className={`input${fieldErrors.email ? ' input-error' : ''}`}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
              }}
              autoComplete="email"
              aria-invalid={!!fieldErrors.email}
              aria-describedby={fieldErrors.email ? 'forgot-email-error' : undefined}
            />
            {getFieldError('email') ? (
              <p id="forgot-email-error" className="form-error">
                {getFieldError('email')}
              </p>
            ) : null}
          </div>

          <button type="submit" className="btn btn-lg btn-primary w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <span className="inline-flex items-center justify-center gap-2">
                <Spinner size={16} />
                Please wait…
              </span>
            ) : (
              'Send reset link'
            )}
          </button>

          <button
            type="button"
            className="text-sm font-medium text-primary hover:underline text-left"
            onClick={() => navigate('/')}
          >
            Back to login
          </button>
        </form>
      </div>
    </div>
  );
};

