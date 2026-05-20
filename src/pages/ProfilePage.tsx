import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Mail, Phone, Settings, Shield, User } from 'lucide-react';
import type { SessionUser } from '../types';
import { PageHeader } from '../components/layout/PageHeader';

interface ProfilePageProps {
  user: SessionUser;
}

function ProfileDetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4 rounded-2xl border border-border bg-white/80 p-4 sm:p-5 shadow-sm">
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary"
        aria-hidden
      >
        <Icon className="h-5 w-5" strokeWidth={2.25} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="compact-label">{label}</p>
        <div className="mt-1.5 text-base text-value">{children}</div>
      </div>
    </div>
  );
}

export const ProfilePage = ({ user }: ProfilePageProps) => {
  const initials = useMemo(() => {
    const n = user.name.trim();
    const parts = n.split(/\s+/).filter(Boolean);
    const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
    return letters || 'U';
  }, [user.name]);

  const isAdmin = user.role === 'admin';

  return (
    <section className="page-shell">
      <PageHeader
        title="My profile"
        subtitle="Your account summary. To change details or your password, use Settings."
        actions={
          <Link to="/settings" className="btn btn-md btn-primary w-full sm:w-auto inline-flex items-center gap-2">
            <Settings className="h-4 w-4 shrink-0" aria-hidden />
            Open settings
          </Link>
        }
      />

      <div className="w-full mx-auto md:mx-0">
        <article className="overflow-hidden rounded-2xl border border-border bg-white shadow-md">
          <div className="relative h-28 sm:h-32 bg-gradient-to-br from-primary/[0.12] via-surface-container/80 to-slate-100/90">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgba(0,53,95,0.08),transparent_50%)]" />
            <div className="absolute -bottom-11 left-5 sm:left-8 flex items-end">
              <div className="flex h-[5.5rem] w-[5.5rem] sm:h-24 sm:w-24 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-lg ring-4 ring-white">
                {user.profile_photo ? (
                  <img
                    src={user.profile_photo}
                    alt={`${user.name} profile photo`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-lg font-medium tracking-tight text-primary sm:text-xl">{initials}</span>
                )}
              </div>
            </div>
          </div>

          <div className="px-5 pb-6 pt-14 sm:px-8 sm:pb-8 sm:pt-16">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight text-primary sm:text-2xl">{user.name}</h2>
                <p className="mt-1 text-sm font-normal text-slate-500 break-all">{user.email}</p>
              </div>
              <span
                className={[
                  'inline-flex w-fit shrink-0 items-center rounded-full px-3 py-1 text-[10px] font-medium uppercase tracking-widest',
                  isAdmin ? 'bg-primary/10 text-primary ring-1 ring-primary/20' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80',
                ].join(' ')}
              >
                {user.role}
              </span>
            </div>

            <p className="mt-6 page-lead leading-relaxed">
              This page is read-only. Updates to your name, email, photo, and password are done in{' '}
              <Link to="/settings" className="font-medium text-primary underline-offset-2 hover:underline">
                Settings
              </Link>
              .
            </p>

            <div className="mt-8 space-y-3">
              <ProfileDetailRow icon={User} label="Display name">
                {user.name}
              </ProfileDetailRow>
              <ProfileDetailRow icon={Mail} label="Email address">
                <span className="break-all">{user.email}</span>
              </ProfileDetailRow>
              <ProfileDetailRow icon={Shield} label="Access level">
                <span className="uppercase">{user.role}</span>
              </ProfileDetailRow>
              {user.extension?.trim() ? (
                <ProfileDetailRow icon={Phone} label="Extension">
                  {user.extension.trim()}
                </ProfileDetailRow>
              ) : null}
            </div>
          </div>
        </article>
      </div>
    </section>
  );
};
