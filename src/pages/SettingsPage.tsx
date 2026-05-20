import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SessionUser } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Spinner } from '../components/ui/Spinner';
import { Shield, Upload, Trash2, User } from 'lucide-react';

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

interface SettingsPageProps {
  user: SessionUser;
  onUpdateProfile: (input: { name: string; email: string; profile_photo?: string | null }) => Promise<void>;
  onResetPassword: (email: string, oldPassword: string, newPassword: string) => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export const SettingsPage = ({ user, onUpdateProfile, onResetPassword, showToast }: SettingsPageProps) => {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [passwordFormAttempted, setPasswordFormAttempted] = useState(false);
  const profileTabRef = useRef<HTMLButtonElement | null>(null);
  const securityTabRef = useRef<HTMLButtonElement | null>(null);

  // For photo UX: preview immediately in the UI, but send either dataURL or null on submit.
  const [photoMode, setPhotoMode] = useState<'unchanged' | 'replace' | 'remove'>('unchanged');
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(user.profile_photo ?? null);
  const [photoPreviewIsObjectUrl, setPhotoPreviewIsObjectUrl] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedPhotoName, setSelectedPhotoName] = useState<string>('');

  const canSubmit = useMemo(() => {
    if (!name.trim()) return false;
    if (!email.trim()) return false;
    const normalizedEmail = email.toLowerCase().trim();
    if (!normalizedEmail.includes('@')) return false;
    return true;
  }, [email, name]);

  const photoInitials = useMemo(() => {
    const n = name.trim();
    const parts = n.split(/\s+/).filter(Boolean);
    const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
    return letters || 'U';
  }, [name]);

  useEffect(() => {
    // Revoke object URL on unmount and when preview URL changes away from object URL.
    return () => {
      if (photoPreviewIsObjectUrl && photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewIsObjectUrl, photoPreviewUrl]);

  useEffect(() => {
    // If the server updated the user's profile photo and we are not in the middle of selecting a new one,
    // sync the preview to the server value so header + preview stay consistent.
    if (photoMode !== 'unchanged') return;
    if (photoPreviewIsObjectUrl && photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoPreviewUrl(user.profile_photo ?? null);
    setPhotoPreviewIsObjectUrl(false);
    setSelectedPhotoFile(null);
  }, [photoMode, photoPreviewIsObjectUrl, photoPreviewUrl, user.profile_photo]);

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setIsSaving(true);
    try {
      const nextName = name.trim();
      const nextEmail = email.toLowerCase().trim();

      if (photoMode === 'replace') {
        if (!selectedPhotoFile) {
          // Safety fallback: nothing to send.
          await onUpdateProfile({ name: nextName, email: nextEmail });
        } else {
          const dataUrl = await fileToDataUrl(selectedPhotoFile);
          await onUpdateProfile({ name: nextName, email: nextEmail, profile_photo: dataUrl });

          // Swap preview from object URL -> stable dataURL and cleanup.
          if (photoPreviewIsObjectUrl && photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
          setPhotoPreviewUrl(dataUrl);
          setPhotoPreviewIsObjectUrl(false);
          setSelectedPhotoFile(null);
          setPhotoMode('unchanged');
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      } else if (photoMode === 'remove') {
        await onUpdateProfile({ name: nextName, email: nextEmail, profile_photo: null });
        if (photoPreviewIsObjectUrl && photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
        setPhotoPreviewUrl(null);
        setPhotoPreviewIsObjectUrl(false);
        setSelectedPhotoFile(null);
        setPhotoMode('unchanged');
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else {
        await onUpdateProfile({ name: nextName, email: nextEmail });
      }

      showToast('Profile updated successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const { newPasswordTrimmed, confirmPasswordTrimmed, passwordsMismatch, canSubmitPassword } = useMemo(() => {
    const next = newPassword.trim();
    const confirm = confirmNewPassword.trim();
    return {
      newPasswordTrimmed: next,
      confirmPasswordTrimmed: confirm,
      passwordsMismatch: confirm.length > 0 && next !== confirm,
      canSubmitPassword: Boolean(currentPassword) && next.length > 0 && confirm.length > 0 && next === confirm,
    };
  }, [confirmNewPassword, currentPassword, newPassword]);

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFormAttempted(true);
    if (isChangingPassword) return;
    if (!canSubmitPassword) return;
    setIsChangingPassword(true);
    try {
      await onResetPassword(user.email, currentPassword, newPasswordTrimmed);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordFormAttempted(false);
      showToast('Password updated successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update password.', 'error');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const onPhotoSelected = (file: File | null | undefined) => {
    if (!file) return;
    if (photoPreviewIsObjectUrl && photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    const objUrl = URL.createObjectURL(file);
    setPhotoPreviewUrl(objUrl);
    setPhotoPreviewIsObjectUrl(true);
    setSelectedPhotoFile(file);
    setPhotoMode('replace');
    setSelectedPhotoName(file.name || '');
  };

  return (
    <section className="page-shell">
      <PageHeader
        title="Settings"
        subtitle={user.role === 'admin' ? 'Profile, security, and shortcuts for admins.' : 'Update your profile and password.'}
        actions={
          <>
            <Link to="/profile" className="btn btn-md btn-secondary w-full sm:w-auto">
              View profile
            </Link>
            {/* {user.role === 'admin' ? (
              <Link to="/users" className="btn btn-md btn-secondary w-full sm:w-auto">
                Manage users
              </Link>
            ) : null} */}
          </>
        }
      />

      <div className="page-panel card-pad w-full mx-auto md:mx-0">
        <div
          className="mb-6 rounded-2xl border border-border bg-surface-muted/90 p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]"
          role="tablist"
          aria-label="Settings sections"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
            e.preventDefault();
            const order: Array<{ key: 'profile' | 'security'; ref: React.RefObject<HTMLButtonElement | null> }> = [
              { key: 'profile', ref: profileTabRef },
              { key: 'security', ref: securityTabRef },
            ];
            const idx = order.findIndex((t) => t.key === activeTab);
            const nextIdx =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? order.length - 1
                  : e.key === 'ArrowLeft'
                    ? (idx + order.length - 1) % order.length
                    : (idx + 1) % order.length;
            const next = order[nextIdx]?.key ?? 'profile';
            setActiveTab(next);
            order[nextIdx]?.ref.current?.focus();
          }}
        >
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={[
                'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00355f]/15',
                activeTab === 'profile'
                  ? 'bg-primary text-primary-foreground shadow-md ring-2 ring-white/50'
                  : 'text-slate-500 hover:bg-white/70 hover:text-slate-800',
              ].join(' ')}
              role="tab"
              id="settings-tab-profile"
              aria-controls="settings-panel-profile"
              aria-selected={activeTab === 'profile'}
              tabIndex={activeTab === 'profile' ? 0 : -1}
              ref={profileTabRef}
            >
              <User size={18} strokeWidth={2.25} className="shrink-0" aria-hidden />
              <span className="truncate">Profile</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={[
                'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00355f]/15',
                activeTab === 'security'
                  ? 'bg-primary text-primary-foreground shadow-md ring-2 ring-white/50'
                  : 'text-slate-500 hover:bg-white/70 hover:text-slate-800',
              ].join(' ')}
              role="tab"
              id="settings-tab-security"
              aria-controls="settings-panel-security"
              aria-selected={activeTab === 'security'}
              tabIndex={activeTab === 'security' ? 0 : -1}
              ref={securityTabRef}
            >
              <Shield size={18} strokeWidth={2.25} className="shrink-0" aria-hidden />
              <span className="truncate">Security</span>
            </button>
          </div>
        </div>

        <div
          id="settings-panel-profile"
          role="tabpanel"
          aria-labelledby="settings-tab-profile"
          hidden={activeTab !== 'profile'}
        >
          {activeTab === 'profile' ? (
            <>
              <div className="mb-5">
                <div className="form-label">Profile</div>
                <div className="mt-1 content-heading">Update profile</div>
                <p className="mt-1 form-help">
                  Update your name, email, and profile photo for this account.
                </p>
              </div>

              <form onSubmit={submit} className="space-y-4">
                <div className="settings-well">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="form-label">Profile photo</div>
                      <div className="mt-1 content-subheading">Preview and update your avatar</div>
                      <p className="mt-1 form-help">
                        PNG, JPG or WEBP. Keep it under a couple MB.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="h-16 w-16 rounded-full overflow-hidden ring-4 ring-slate-100 bg-slate-50 flex items-center justify-center">
                        {photoPreviewUrl ? (
                          <img src={photoPreviewUrl} alt="Profile preview" className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-slate-700 text-sm font-medium uppercase">{photoInitials}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
                    <input
                      ref={fileInputRef}
                      id="profile-photo"
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={isSaving}
                      onChange={(e) => onPhotoSelected(e.target.files?.[0])}
                    />

                    <button
                      type="button"
                      className="btn btn-md btn-secondary inline-flex items-center gap-2"
                      disabled={isSaving}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={16} aria-hidden="true" />
                      {photoPreviewUrl ? 'Change photo' : 'Upload photo'}
                    </button>

                    <div className="min-w-0 flex-1 form-help truncate">
                      {selectedPhotoName
                        ? `Selected: ${selectedPhotoName}`
                        : photoPreviewUrl
                          ? 'Current photo selected'
                          : 'No photo selected'}
                    </div>

                    {photoPreviewUrl ? (
                      <button
                        type="button"
                        className="btn btn-md btn-secondary inline-flex items-center gap-2"
                        disabled={isSaving}
                        onClick={() => {
                          if (photoPreviewIsObjectUrl && photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
                          setSelectedPhotoFile(null);
                          setSelectedPhotoName('');
                          setPhotoPreviewUrl(null);
                          setPhotoPreviewIsObjectUrl(false);
                          setPhotoMode('remove');
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label className="form-label block">Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    type="text"
                    className="mt-1 w-full input"
                    placeholder="Enter your name"
                    disabled={isSaving}
                  />
                </div>
                <div>
                  <label className="form-label block">Email</label>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    className="mt-1 w-full input"
                    placeholder="Enter your email"
                    autoComplete="email"
                    disabled={isSaving}
                  />
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button className="btn btn-md btn-primary" type="submit" disabled={!canSubmit || isSaving}>
                    {isSaving ? (
                      <span className="inline-flex items-center gap-2">
                        <Spinner size={16} />
                        Saving…
                      </span>
                    ) : (
                      'Update profile'
                    )}
                  </button>
                  <Link to="/" className="btn btn-md btn-secondary">
                    Back to dashboard
                  </Link>
                </div>
              </form>
            </>
          ) : null}
        </div>

        <div
          id="settings-panel-security"
          role="tabpanel"
          aria-labelledby="settings-tab-security"
          hidden={activeTab !== 'security'}
        >
          {activeTab === 'security' ? (
            <>
              <div className="mb-5">
                <div className="form-label">Security</div>
                <div className="mt-1 content-heading">Change password</div>
                <p className="mt-1 form-help">Update your password after logging in.</p>
              </div>

              <form onSubmit={submitPassword} className="space-y-4" noValidate>
                <div>
                  <label className="form-label block">Current password</label>
                  <div className="relative mt-1">
                    <input
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      type={showCurrentPassword ? 'text' : 'password'}
                      className={`w-full input pr-12${passwordFormAttempted && !currentPassword ? ' input-error' : ''}`}
                      autoComplete="current-password"
                      disabled={isChangingPassword}
                      aria-invalid={passwordFormAttempted && !currentPassword}
                      aria-describedby={
                        passwordFormAttempted && !currentPassword ? 'settings-current-password-error' : undefined
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                      onClick={() => setShowCurrentPassword((v) => !v)}
                      aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                      aria-pressed={showCurrentPassword}
                      disabled={isChangingPassword}
                    >
                      {showCurrentPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                    </button>
                  </div>
                  {passwordFormAttempted && !currentPassword ? (
                    <p id="settings-current-password-error" className="mt-1.5 text-xs font-semibold text-rose-600">
                      Current password is required.
                    </p>
                  ) : null}
                </div>
                <div>
                  <label className="form-label block">New password</label>
                  <div className="relative mt-1">
                    <input
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      type={showNewPassword ? 'text' : 'password'}
                      className={`w-full input pr-12${(passwordFormAttempted && !newPasswordTrimmed) || passwordsMismatch ? ' input-error' : ''
                        }`}
                      autoComplete="new-password"
                      disabled={isChangingPassword}
                      aria-invalid={(passwordFormAttempted && !newPasswordTrimmed) || passwordsMismatch}
                      aria-describedby={
                        passwordFormAttempted && !newPasswordTrimmed ? 'settings-new-password-error' : undefined
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      aria-pressed={showNewPassword}
                      disabled={isChangingPassword}
                    >
                      {showNewPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                    </button>
                  </div>
                  {passwordFormAttempted && !newPasswordTrimmed ? (
                    <p id="settings-new-password-error" className="mt-1.5 text-xs font-semibold text-rose-600">
                      New password is required.
                    </p>
                  ) : null}
                </div>
                <div>
                  <label className="form-label block">Confirm new password</label>
                  <div className="relative mt-1">
                    <input
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      type={showConfirmNewPassword ? 'text' : 'password'}
                      className={`w-full input pr-12${(passwordFormAttempted && !confirmPasswordTrimmed) || passwordsMismatch ? ' input-error' : ''
                        }`}
                      autoComplete="new-password"
                      disabled={isChangingPassword}
                      aria-invalid={(passwordFormAttempted && !confirmPasswordTrimmed) || passwordsMismatch}
                      aria-describedby={
                        (passwordFormAttempted && !confirmPasswordTrimmed) || passwordsMismatch
                          ? 'settings-confirm-password-error'
                          : undefined
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                      onClick={() => setShowConfirmNewPassword((v) => !v)}
                      aria-label={showConfirmNewPassword ? 'Hide confirm password' : 'Show confirm password'}
                      aria-pressed={showConfirmNewPassword}
                      disabled={isChangingPassword}
                    >
                      {showConfirmNewPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                    </button>
                  </div>
                  {passwordFormAttempted && !confirmPasswordTrimmed && !passwordsMismatch ? (
                    <p id="settings-confirm-password-error" className="mt-1.5 text-xs font-semibold text-rose-600">
                      Confirm new password is required.
                    </p>
                  ) : passwordsMismatch ? (
                    <p id="settings-confirm-password-error" className="mt-1.5 text-xs font-semibold text-rose-600">
                      New password and confirm password do not match.
                    </p>
                  ) : null}
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    className="btn btn-md btn-primary"
                    type="submit"
                  >
                    {isChangingPassword ? (
                      <span className="inline-flex items-center gap-2">
                        <Spinner size={16} />
                        Updating…
                      </span>
                    ) : (
                      'Update password'
                    )}
                  </button>
                </div>
              </form>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
};

