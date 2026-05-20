import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { Spinner } from './Spinner';

export const statAccents = {
  assignedDaily: {
    bar: 'border-l-4 border-primary',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-blue-50 text-primary',
    value: 'text-primary',
  },
  assignedWeekly: {
    bar: 'border-l-4 border-[#6366f1]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-indigo-50 text-[#6366f1]',
    value: 'text-primary',
  },
  daily: {
    bar: 'border-l-4 border-[#0ea5e9]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-sky-50 text-[#0ea5e9]',
    value: 'text-primary',
  },
  weekly: {
    bar: 'border-l-4 border-[#8b5cf6]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-violet-50 text-[#8b5cf6]',
    value: 'text-primary',
  },
  totalWeeklyDone: {
    bar: 'border-l-4 border-[#10b981]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-emerald-50 text-[#10b981]',
    value: 'text-primary',
  },
  totalYesterdayDone: {
    bar: 'border-l-4 border-[#f59e0b]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-amber-50 text-[#f59e0b]',
    value: 'text-primary',
  },
  peak: {
    bar: 'border-l-4 border-[#d97706]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-amber-50 text-[#d97706]',
    value: 'text-primary',
  },
  yesterday: {
    bar: 'border-l-4 border-[#ec4899]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-pink-50 text-[#ec4899]',
    value: 'text-primary',
  },
  extCallsYesterday: {
    bar: 'border-l-4 border-[#0284c7]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-sky-50 text-[#0284c7]',
    value: 'text-primary',
  },
  extCallsWeekly: {
    bar: 'border-l-4 border-[#7c3aed]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-violet-50 text-[#7c3aed]',
    value: 'text-primary',
  },
  extDiffYesterday: {
    bar: 'border-l-4 border-[#0d9488]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-teal-50 text-[#0d9488]',
    value: 'text-primary',
  },
  extDiffWeekly: {
    bar: 'border-l-4 border-[#c2410c]',
    surface: 'bg-white border border-slate-100 hover:border-primary shadow-sm',
    iconWrap: 'bg-orange-50 text-[#c2410c]',
    value: 'text-primary',
  },
} as const;

export type StatAccent = keyof typeof statAccents;

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent,
  loading = false,
}: {
  title: string;
  value: React.ReactNode;
  subtitle?: string;
  icon: LucideIcon;
  accent: StatAccent;
  loading?: boolean;
}) {
  const a = statAccents[accent];
  return (
    <article
      className={[
        'flex min-w-0 gap-3 rounded-2xl border p-3 sm:p-4 group h-full',
        'transition-all duration-200 hover:shadow-lg hover:-translate-y-px',
        a.surface,
        a.bar,
      ].join(' ')}
    >
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${a.iconWrap} transition-transform group-hover:scale-105`}
        aria-hidden="true"
      >
        <Icon className="h-4.5 w-4.5" strokeWidth={2.5} />
      </div>
      <div className="min-w-0 flex flex-1 flex-col">
        <h3 className="metric-label text-[10px] sm:text-[11px] leading-tight">{title}</h3>
        <p
          className={[
            'mt-1.5 text-xl sm:text-2xl font-bold tabular-nums tracking-tighter min-h-[1.75rem] flex items-center',
            loading ? '' : a.value,
          ].join(' ')}
        >
          {loading ? <Spinner size={28} label="Loading…" /> : value}
        </p>
        {subtitle ? (
          <p className="metric-footnote">{subtitle}</p>
        ) : (
          <div className="mt-auto pt-1.5 h-[0.9rem]" />
        )}
      </div>
    </article>
  );
}

/** Dashboard summary strip: auto-fit columns so cards don’t squeeze on narrow viewports. */
export const statSummaryGridClass =
  'grid gap-3 sm:gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))]';

export const statSummaryGridClassTwoCol = 'grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4';
