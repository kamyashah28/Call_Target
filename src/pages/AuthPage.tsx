import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { FieldErrors } from '../api/validation';
import { getValidationErrors, isValidEmailAddress } from '../api/validation';
import { HttpError } from '../api/http';
import { getApiErrorInfo } from '../api/error';

interface AuthPageProps {
  onLogin: (email: string, password: string) => void | Promise<void>;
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

function normalizeAuthFieldErrors(input: FieldErrors): FieldErrors {
  const next: FieldErrors = {};
  for (const [rawKey, messages] of Object.entries(input)) {
    const key = rawKey.toLowerCase();
    if (
      key === 'name' ||
      key === 'username' ||
      key === 'user_name' ||
      key.endsWith('.name') ||
      key.endsWith('.username') ||
      key.endsWith('.user_name')
    ) {
      next.name = [...(next.name ?? []), ...messages];
      continue;
    }
    if (key === 'email' || key.endsWith('.email')) {
      next.email = [...(next.email ?? []), ...messages];
      continue;
    }
    if (key === 'password' || key.endsWith('.password')) {
      next.password = [...(next.password ?? []), ...messages];
      continue;
    }
  }
  return next;
}

function mapAuthMessageToFieldErrors(message: string): FieldErrors {
  const lower = message.toLowerCase();
  const fields: FieldErrors = {};

  if (
    lower.includes('user name') ||
    lower.includes('username') ||
    lower.includes('name already') ||
    lower.includes('name is already')
  ) {
    fields.name = [message];
  }
  if (lower.includes('email')) {
    fields.email = [message];
  }
  if (lower.includes('password')) {
    fields.password = [message];
  }

  return fields;
}

export const AuthPage = ({ onLogin, showToast }: AuthPageProps) => {
  const navigate = useNavigate();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const resetForm = React.useCallback(() => {
    setEmail('');
    setPassword('');
    setFieldErrors({});
    setShowPassword(false);
  }, []);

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

  const toFriendlyError = (err: unknown): { formError: string; fieldErrors: FieldErrors } => {
    const v = getValidationErrors(err);
    if (v) {
      const formError = v.formErrors.join('\n');
      const normalized = normalizeAuthFieldErrors(v.fieldErrors);
      if (Object.keys(normalized).length) {
        return { formError, fieldErrors: normalized };
      }
      const mappedFromForm = mapAuthMessageToFieldErrors(formError);
      return { formError, fieldErrors: mappedFromForm };
    }

    if (err instanceof HttpError) {
      const apiInfo = getApiErrorInfo(err);
      const apiMessage = apiInfo.message?.trim() ?? '';
      const lowerApiMessage = apiMessage.toLowerCase();
      if (err.status === 401) {
        // Keep credential failures as a single API/form-level error (toast),
        // instead of duplicating the same message under both fields.
        return { formError: 'Invalid email or password.', fieldErrors: {} };
      }
      if (err.status === 403) return { formError: 'You do not have access to sign in.', fieldErrors: {} };
      if (err.status === 409) {
        if (lowerApiMessage.includes('username') || lowerApiMessage.includes('user name') || lowerApiMessage.includes('name already')) {
          return {
            formError: '',
            fieldErrors: { name: ['User name already exists. Please use a unique user name.'] },
          };
        }
        if (lowerApiMessage.includes('email')) {
          return {
            formError: '',
            fieldErrors: { email: ['An account with this email already exists.'] },
          };
        }
        // If the API doesn't specify which field conflicts, default to highlighting email on register.
        // Most real-world conflicts here are email collisions.
        return { formError: apiMessage || 'Account already exists.', fieldErrors: {} };
      }
      if (err.status >= 500) return { formError: 'Server error. Please try again in a moment.', fieldErrors: {} };
      const mappedFromHttpMessage = mapAuthMessageToFieldErrors(apiMessage);
      if (Object.keys(mappedFromHttpMessage).length) {
        return { formError: '', fieldErrors: mappedFromHttpMessage };
      }
      return { formError: apiMessage || 'Request failed.', fieldErrors: {} };
    }

    if (err instanceof Error) {
      const msg = err.message?.trim();
      if (/failed to fetch/i.test(msg)) {
        return { formError: 'Network error. Please check your connection and API URL.', fieldErrors: {} };
      }
      const mappedFromErrorMessage = mapAuthMessageToFieldErrors(msg || '');
      if (Object.keys(mappedFromErrorMessage).length) {
        return { formError: '', fieldErrors: mappedFromErrorMessage };
      }
      return { formError: msg || 'Request failed.', fieldErrors: {} };
    }

    return { formError: 'Request failed.', fieldErrors: {} };
  };

  const validateClientForm = (): FieldErrors => {
    const nextErrors: FieldErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = ['Email is required.'];
    } else if (!isValidEmailAddress(trimmedEmail)) {
      nextErrors.email = ['Enter a valid email address (e.g. name@example.com).'];
    }

    if (!password.trim()) {
      nextErrors.password = ['Password is required.'];
    } else if (password.length < 6) {
      nextErrors.password = ['Password must be at least 6 characters.'];
    }

    return nextErrors;
  };

  const firstFieldErrorMessage = (errors: FieldErrors): string | null => {
    for (const messages of Object.values(errors)) {
      if (messages?.length) return messages[0];
    }
    return null;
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
      const trimmedEmail = email.trim();
      await onLogin(trimmedEmail, password);
    } catch (err) {
      const friendly = toFriendlyError(err);
      setFieldErrors(normalizeAuthFieldErrors(friendly.fieldErrors));
      const inlineFieldMessage = firstFieldErrorMessage(friendly.fieldErrors);
      if (friendly.formError && friendly.formError !== inlineFieldMessage) {
        showToast(friendly.formError, 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="space-y-1">
          <h1 className="section-title">iFlair Call Target</h1>
          <p className="section-subtitle">Sign in with your work email and password.</p>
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
              aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
            />
            {getFieldError('email') ? (
              <p id="auth-email-error" className="form-error">
                {getFieldError('email')}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label className="form-label">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                className={`input pr-12${fieldErrors.password ? ' input-error' : ''}`}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                autoComplete="current-password"
                aria-invalid={!!fieldErrors.password}
                aria-describedby={fieldErrors.password ? 'auth-password-error' : undefined}
              />
              <button
                type="button"
                className="icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
              </button>
            </div>
            {getFieldError('password') ? (
              <p id="auth-password-error" className="form-error">
                {getFieldError('password')}
              </p>
            ) : null}
          </div>

          <button type="submit" className="btn btn-lg btn-primary w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Please wait…' : 'Login'}
          </button>
        </form>

        <button
          className="text-sm font-bold text-primary hover:underline text-left"
          onClick={() => {
            resetForm();
            navigate('/auth/forgot-password');
          }}
        >
          Forgot password?
        </button>
      </div>
    </div>
  );
};
