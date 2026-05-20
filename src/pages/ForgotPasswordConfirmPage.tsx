import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { HttpError } from '../api/http';
import { getApiErrorInfo } from '../api/error';
import type { FieldErrors } from '../api/validation';
import { getValidationErrors } from '../api/validation';
import { confirmForgotPassword } from '../auth';
import { Spinner } from '../components/ui/Spinner';

interface ForgotPasswordConfirmPageProps {
  showToast: (message: string, type?: 'success' | 'error') => void;
}

const EyeIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 3l18 18" />
    <path d="M10.6 10.6a2 2 0 002.8 2.8" />
    <path d="M9.9 4.2A10.6 10.6 0 0112 5c6.5 0 10 7 10 7a18.1 18.1 0 01-4.2 5.4" />
    <path d="M6.6 6.6A18.1 18.1 0 002 12s3.5 7 10 7a10.6 10.6 0 005.1-1.4" />
  </svg>
);

function useQueryParam(name: string): string {
  const location = useLocation();
  return React.useMemo(() => {
    const sp = new URLSearchParams(location.search);
    return (sp.get(name) ?? '').toString();
  }, [location.search, name]);
}

function normalizeFieldErrors(input: FieldErrors): FieldErrors {
  const next: FieldErrors = {};
  for (const [rawKey, messages] of Object.entries(input)) {
    const key = rawKey.toLowerCase();
    if (key === 'password' || key.endsWith('.password')) {
      next.password = [...(next.password ?? []), ...messages];
      continue;
    }
    const isConfirm =
      key === 'confirmnewpassword' ||
      key === 'confirm_new_password' ||
      key === 'confirm_newpassword' ||
      key === 'password_confirmation' ||
      key.endsWith('.confirmnewpassword') ||
      key.endsWith('.confirm_new_password') ||
      key.endsWith('password_confirmation');
    if (isConfirm) {
      next.confirmNewPassword = [...(next.confirmNewPassword ?? []), ...messages];
      continue;
    }
  }
  return next;
}

export const ForgotPasswordConfirmPage = ({ showToast }: ForgotPasswordConfirmPageProps) => {
  const navigate = useNavigate();
  const token = useQueryParam('token');

  const [password, setPassword] = React.useState('');
  const [confirmNewPassword, setConfirmNewPassword] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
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
    if (!token.trim()) {
      nextErrors.form = ['Missing token. Please use the link from your email.'];
      return nextErrors;
    }
    if (!password.trim()) nextErrors.password = ['New password is required.'];
    if (password.trim() && password.length < 6) nextErrors.password = ['New password must be at least 6 characters.'];
    if (!confirmNewPassword.trim()) nextErrors.confirmNewPassword = ['Confirm new password is required.'];
    if (password.trim() && confirmNewPassword.trim() && password !== confirmNewPassword) {
      nextErrors.confirmNewPassword = ['New password and confirm password do not match.'];
    }
    return nextErrors;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFieldErrors({});

    const clientErrors = validateClientForm();
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      const msg = (clientErrors.form ?? []).join('\n').trim();
      if (msg) showToast(msg, 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      await confirmForgotPassword({
        token: token.trim(),
        password,
        confirmNewPassword,
      });
      showToast('Password updated successfully. Please login.', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      const v = getValidationErrors(err);
      if (v) {
        const normalized = normalizeFieldErrors(v.fieldErrors);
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
          <h1 className="section-title">Set new password</h1>
          <p className="section-subtitle">Choose a strong password and confirm it below.</p>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1">
            <label className="form-label">New Password</label>
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                className={`input pr-12${fieldErrors.password ? ' input-error' : ''}`}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                autoComplete="new-password"
                aria-invalid={!!fieldErrors.password}
              />
              <button
                type="button"
                className="icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                onClick={() => setShowNewPassword((v) => !v)}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showNewPassword}
              >
                {showNewPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
              </button>
            </div>
            {getFieldError('password') ? (
              <p className="form-error">{getFieldError('password')}</p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label className="form-label">Confirm New Password</label>
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                className={`input pr-12${fieldErrors.confirmNewPassword ? ' input-error' : ''}`}
                value={confirmNewPassword}
                onChange={(e) => {
                  setConfirmNewPassword(e.target.value);
                  clearFieldError('confirmNewPassword');
                }}
                autoComplete="new-password"
                aria-invalid={!!fieldErrors.confirmNewPassword}
              />
              <button
                type="button"
                className="icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showConfirmPassword}
              >
                {showConfirmPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
              </button>
            </div>
            {getFieldError('confirmNewPassword') ? (
              <p className="form-error">{getFieldError('confirmNewPassword')}</p>
            ) : null}
          </div>

          <button type="submit" className="btn btn-lg btn-primary w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <span className="inline-flex items-center justify-center gap-2">
                <Spinner size={16} />
                Please wait…
              </span>
            ) : (
              'Update password'
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

