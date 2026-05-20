import React from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, CalendarCheck, CalendarDays, CalendarRange, History, Target } from 'lucide-react';
import type { BdeCallStatsResult, CallCount, CallCountEntriesItem, UserRecord } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { listCallCountEntries } from '../api/callCounts';
import { parseCallCountEntriesWeekPayload } from '../lib/callCountEntriesWeek';
import { findCallTargetForUser } from '../lib/userCallTarget';
import { getApiErrorInfo, isAuthRedirectError } from '../api/error';
import { firstMessageLine } from '../lib/text';
import { StatCard, statSummaryGridClass } from '../components/ui/StatCard';
import {
  fridayEndOfWeekLocal,
  fromYmdLocal,
  mondayStartOfWeekLocal,
  todayYmdLocal,
  toYmdLocal,
  yesterdayYmdLocal,
} from '../lib/localDateYmd';

interface UserCallSummaryPageProps {
  users: UserRecord[];
  callCounts?: CallCount[];
}

function sortedEntriesDesc(rows: CallCountEntriesItem[]): CallCountEntriesItem[] {
  return [...rows].sort((a, b) => {
    const c = b.date.localeCompare(a.date);
    if (c !== 0) return c;
    return 0;
  });
}

export const UserCallSummaryPage = ({ users, callCounts = [] }: UserCallSummaryPageProps) => {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const routerLocation = useLocation();
  const userId = params.userId ?? '';

  const user = React.useMemo(() => users.find((u) => String(u.id) === String(userId)) ?? null, [users, userId]);

  const [stats, setStats] = React.useState<BdeCallStatsResult | null>(null);
  const [entries, setEntries] = React.useState<CallCountEntriesItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [filterMode, setFilterMode] = React.useState<'week' | 'day'>('day');
  const [weekAnchorYmd, setWeekAnchorYmd] = React.useState('');
  const [weekStartYmd, setWeekStartYmd] = React.useState('');
  const [weekEndYmd, setWeekEndYmd] = React.useState('');
  const [dateValueYmd, setDateValueYmd] = React.useState('');
  const [rangeError, setRangeError] = React.useState('');
  const dayTabRef = React.useRef<HTMLButtonElement | null>(null);
  const weekTabRef = React.useRef<HTMLButtonElement | null>(null);

  const backTo = React.useMemo(() => {
    const state = routerLocation.state as unknown as { from?: string } | null;
    const from = state?.from?.trim();
    if (from) return from;

    // Fallback: keep the same main section the user last used.
    try {
      const last = window.sessionStorage.getItem('iflair:lastMainTab');
      if (last === 'team-calls') return '/team-calls';
      if (last === 'dashboard') return '/';
    } catch {
      // ignore
    }
    return '/call-targets';
  }, [routerLocation.state]);

  const backLabel = React.useMemo(() => {
    if (backTo.startsWith('/team-calls')) return 'Back to Team Calls';
    if (backTo === '/' || backTo.startsWith('/?')) return 'Back to Dashboard';
    if (backTo.startsWith('/users')) return 'Back to Users';
    if (backTo.startsWith('/call-targets')) return 'Back to Call Targets';
    return 'Back';
  }, [backTo]);

  /** Deep link: `/users/:id/calls?date=YYYY-MM-DD` pre-fills day view and fetches that date. */
  React.useEffect(() => {
    const raw = searchParams.get('date')?.trim() ?? '';
    if (raw && fromYmdLocal(raw)) {
      setDateValueYmd(raw);
      setWeekAnchorYmd(raw);
      setFilterMode('day');
      return;
    }
    if (raw && !fromYmdLocal(raw)) {
      setDateValueYmd('');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('date');
          return next;
        },
        { replace: true },
      );
      return;
    }
    setDateValueYmd('');
  }, [searchParams, userId, setSearchParams]);

  const handleFilterMode = React.useCallback(
    (mode: 'day' | 'week') => {
      if (mode === filterMode) return;
      setRangeError('');
      if (mode === 'week') {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('date');
            return next;
          },
          { replace: true },
        );
        setWeekAnchorYmd((w) => {
          if (w.trim()) return w;
          const fromDay = dateValueYmd.trim();
          return fromDay || w;
        });
      } else {
        setDateValueYmd((d) => {
          if (d.trim()) return d;
          const fromWeek = weekAnchorYmd.trim();
          return fromWeek || d;
        });
      }
      setFilterMode(mode);
    },
    [filterMode, dateValueYmd, weekAnchorYmd, setSearchParams],
  );

  React.useEffect(() => {
    if (!user) return;
    const bdeName = user.name?.trim() ?? '';
    if (!bdeName) {
      setError('Missing BDE name.');
      setStats(null);
      setEntries([]);
      return;
    }

    const now = new Date();
    const weekStart = mondayStartOfWeekLocal(now);
    const weekEnd = fridayEndOfWeekLocal(weekStart);
    setWeekStartYmd((prev) => prev || toYmdLocal(weekStart));
    setWeekEndYmd((prev) => prev || toYmdLocal(weekEnd));
    setRangeError('');

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  React.useEffect(() => {
    // Recompute Mon–Fri from picked day, or from today when the week field is left blank.
    const anchorTrim = weekAnchorYmd.trim();
    const base = anchorTrim ? fromYmdLocal(anchorTrim) : fromYmdLocal(todayYmdLocal());
    if (!base) return;
    const weekStart = mondayStartOfWeekLocal(base);
    const weekEnd = fridayEndOfWeekLocal(weekStart);
    setWeekStartYmd(toYmdLocal(weekStart));
    setWeekEndYmd(toYmdLocal(weekEnd));
  }, [weekAnchorYmd]);

  React.useEffect(() => {
    if (!user) return;
    const bdeName = user.name?.trim() ?? '';
    if (!bdeName) return;

    const start = weekStartYmd.trim();
    const end = weekEndYmd.trim();
    const today = fromYmdLocal(todayYmdLocal())!;
    const effectiveDayForFetch =
      filterMode === 'day'
        ? dateValueYmd.trim() || yesterdayYmdLocal()
        : weekAnchorYmd.trim() || yesterdayYmdLocal();
    const effectiveWeekAnchor = weekAnchorYmd.trim() || todayYmdLocal();

    if (filterMode === 'week') {
      const anchorDate = fromYmdLocal(effectiveWeekAnchor);
      if (!anchorDate) {
        setRangeError('Enter a valid current day.');
        return;
      }
      if (anchorDate > today) {
        setRangeError('Future dates are not allowed.');
        return;
      }
      if (!start || !end) return;
      const startDate = fromYmdLocal(start);
      const endDate = fromYmdLocal(end);
      if (!startDate || !endDate) {
        setRangeError('Enter a valid week range.');
        return;
      }
      if (endDate < startDate) {
        setRangeError('Week end must be on or after week start.');
        return;
      }
      setRangeError('');
    } else {
      const d = fromYmdLocal(effectiveDayForFetch);
      if (!d) {
        setRangeError('Enter a valid date.');
        return;
      }
      if (d > today) {
        setRangeError('Future dates are not allowed.');
        return;
      }
      setRangeError('');
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const focusedDateYmd =
          filterMode === 'day'
            ? effectiveDayForFetch
            : weekAnchorYmd.trim() || yesterdayYmdLocal();

        const raw =
          filterMode === 'week'
            ? await listCallCountEntries({ bde_name: bdeName, week_start: start, week_end: end })
            : await listCallCountEntries({ bde_name: bdeName, date_value: effectiveDayForFetch });
        if (cancelled) return;
        if (filterMode === 'week') {
          const p = parseCallCountEntriesWeekPayload(raw);
          setEntries(sortedEntriesDesc(p.items));
          const yRow = p.items.find((r) => r.date === focusedDateYmd) ?? null;
          setStats({
            yesterdayTotal: yRow?.total_calls_done ?? 0,
            weekToDateTotal: p.weekToDateTotal,
            yesterdayAssigned: yRow?.assigned_calls,
            weekAssigned: p.weekAssigned,
            weekDateRange: p.weekDateRange.trim() || undefined,
          });
        } else if (Array.isArray(raw)) {
          const safe = raw as CallCountEntriesItem[];
          setEntries(safe);
          const yRow = safe.find((r) => r.date === focusedDateYmd) ?? null;
          setStats({
            yesterdayTotal: yRow?.total_calls_done ?? 0,
            weekToDateTotal: 0,
            yesterdayAssigned: yRow?.assigned_calls,
          });
        } else {
          setEntries([]);
          setStats(null);
        }
      } catch (e) {
        if (cancelled) return;
        if (isAuthRedirectError(e)) return;
        setStats(null);
        setEntries([]);
        setError(firstMessageLine(getApiErrorInfo(e, 'Failed to load call entries.').message));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, filterMode, weekAnchorYmd, weekStartYmd, weekEndYmd, dateValueYmd]);

  if (!user) {
    return (
      <div className="page-shell min-w-0 max-w-full">
        <div className="w-full min-w-0 max-w-6xl mx-auto space-y-4 md:space-y-6">
          <div className="flex justify-start">
            <Link
              to={backTo}
              className="btn btn-md btn-secondary inline-flex w-full sm:w-auto items-center justify-center gap-2"
            >
              <ArrowLeft size={18} strokeWidth={2.25} aria-hidden />
              {backLabel}
            </Link>
          </div>
          <PageHeader title="Call activity" subtitle="That user could not be found." />
        </div>
      </div>
    );
  }

  const targetRow = findCallTargetForUser(user, callCounts);
  const effectiveDayYmd = filterMode === 'day' ? dateValueYmd.trim() || yesterdayYmdLocal() : weekAnchorYmd.trim() || yesterdayYmdLocal();
  const usesDefaultYesterday = filterMode === 'day' ? dateValueYmd.trim() === '' : weekAnchorYmd.trim() === '';
  const dayAssignedTitle = usesDefaultYesterday ? 'Assigned yesterday' : 'Assigned — selected date';
  const dayDoneTitle = usesDefaultYesterday ? 'Calls done yesterday' : 'Calls done — selected date';
  const daySubtitle = `Date: ${effectiveDayYmd}`;
  const weekCardsSubtitle =
    filterMode === 'week'
      ? stats?.weekDateRange?.trim()
        ? `Week: ${stats.weekDateRange.trim()}`
        : weekStartYmd && weekEndYmd
          ? `Range: ${weekStartYmd} -> ${weekEndYmd}` : '' : '';

  const dayAssignedDisplay =
    loading ? null : (stats?.yesterdayAssigned ?? targetRow?.daily_calls) != null
      ? (stats?.yesterdayAssigned ?? targetRow?.daily_calls)!.toLocaleString()
      : '—';
  const dayDoneDisplay = loading || !stats ? null : stats.yesterdayTotal.toLocaleString();

  const assignedWeekDisplay =
    loading
      ? null
      : (stats?.weekAssigned ?? targetRow?.weekly_calls) != null
        ? (stats?.weekAssigned ?? targetRow?.weekly_calls)!.toLocaleString()
        : '—';

  const callsDoneWeekDisplay = loading || !stats ? null : stats.weekToDateTotal.toLocaleString();
  const rowsForTable = sortedEntriesDesc(entries);
  const isBdeNameNotFoundError = /bde_name\s+not\s+found/i.test(error.trim());

  return (
    <div className="page-shell min-w-0 max-w-full">
      <div className="w-full min-w-0 max-w-6xl mx-auto space-y-4 md:space-y-6">
        <div className="flex justify-start">
          <Link
            to={backTo}
            className="btn btn-md btn-secondary inline-flex w-full sm:w-auto items-center justify-center gap-2"
          >
            <ArrowLeft size={18} strokeWidth={2.25} aria-hidden />
            {backLabel}
          </Link>
        </div>
        <PageHeader
          title="Call activity"
          subtitle={
            <span>
              <span className="text-value">{user.name}</span>
              <span className="text-slate-500 font-semibold"> · </span>
              <span className="break-all page-lead">{user.email}</span>
            </span>
          }
        />

        {!isBdeNameNotFoundError ? (
          <div className="page-panel card-pad w-full min-w-0 max-w-full">
            <div className="min-w-0 space-y-1">
              <div className="compact-label">Filters</div>
              <p className="page-highlight">Choose day-wise or week-wise call data.</p>
            </div>

            <div
              className="mt-5 mb-6 rounded-2xl border border-border bg-surface-muted/90 p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]"
              role="tablist"
              aria-label="Call data view"
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
                e.preventDefault();
                const order: Array<{ key: 'day' | 'week'; ref: React.RefObject<HTMLButtonElement | null> }> = [
                  { key: 'day', ref: dayTabRef },
                  { key: 'week', ref: weekTabRef },
                ];
                const idx = order.findIndex((t) => t.key === filterMode);
                const nextIdx =
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? order.length - 1
                      : e.key === 'ArrowLeft'
                        ? (idx + order.length - 1) % order.length
                        : (idx + 1) % order.length;
                const next = order[nextIdx]?.key ?? 'day';
                if (next !== filterMode) handleFilterMode(next);
                order[nextIdx]?.ref.current?.focus();
              }}
            >
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => handleFilterMode('day')}
                  className={[
                    'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00355f]/15',
                    filterMode === 'day'
                      ? 'bg-primary text-primary-foreground shadow-md ring-2 ring-white/50'
                      : 'text-slate-500 hover:bg-white/70 hover:text-slate-800',
                  ].join(' ')}
                  role="tab"
                  id="call-summary-tab-day"
                  aria-controls="call-summary-panel-day"
                  aria-selected={filterMode === 'day'}
                  tabIndex={filterMode === 'day' ? 0 : -1}
                  ref={dayTabRef}
                >
                  <CalendarDays size={18} strokeWidth={2.25} className="shrink-0" aria-hidden />
                  <span className="truncate">Day-wise</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleFilterMode('week')}
                  className={[
                    'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00355f]/15',
                    filterMode === 'week'
                      ? 'bg-primary text-primary-foreground shadow-md ring-2 ring-white/50'
                      : 'text-slate-500 hover:bg-white/70 hover:text-slate-800',
                  ].join(' ')}
                  role="tab"
                  id="call-summary-tab-week"
                  aria-controls="call-summary-panel-week"
                  aria-selected={filterMode === 'week'}
                  tabIndex={filterMode === 'week' ? 0 : -1}
                  ref={weekTabRef}
                >
                  <CalendarRange size={18} strokeWidth={2.25} className="shrink-0" aria-hidden />
                  <span className="truncate">Week-wise</span>
                </button>
              </div>
            </div>

            <div
              id="call-summary-panel-week"
              role="tabpanel"
              aria-labelledby="call-summary-tab-week"
              className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5"
              hidden={filterMode !== 'week'}
            >
              <label className="block min-w-0">
                <span className="block compact-label">Pick a Day</span>
                <input
                  type="date"
                  value={weekAnchorYmd}
                  onChange={(e) => setWeekAnchorYmd(e.target.value)}
                  max={todayYmdLocal()}
                  className="input-elevated mt-2"
                />
              </label>
              <div className="block min-w-0">
                <span className="block compact-label">Week Range (Mon-Fri)</span>
                <div
                  className="input-display-readonly mt-2"
                  aria-live="polite"
                >
                  {weekStartYmd && weekEndYmd ? `${weekStartYmd} -> ${weekEndYmd}` : '—'}
                </div>
              </div>
            </div>

            <div
              id="call-summary-panel-day"
              role="tabpanel"
              aria-labelledby="call-summary-tab-day"
              className="grid grid-cols-1 gap-3 sm:max-w-md"
              hidden={filterMode !== 'day'}
            >
              <label className="block min-w-0">
                <span className="block compact-label">Date</span>
                <input
                  type="date"
                  value={dateValueYmd}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDateValueYmd(v);
                    setSearchParams(
                      (prev) => {
                        const next = new URLSearchParams(prev);
                        if (v.trim()) next.set('date', v.trim());
                        else next.delete('date');
                        return next;
                      },
                      { replace: true },
                    );
                  }}
                  max={todayYmdLocal()}
                  className="input-elevated mt-2"
                />
                <p className="form-help mt-2">
                  Leave blank to use yesterday ({yesterdayYmdLocal()}) for assigned / calls done.
                </p>
              </label>
            </div>

            {rangeError ? <div className="mt-4 text-sm font-medium text-red-700">{rangeError}</div> : null}
          </div>
        ) : null}

        {error ? (
          <div className="page-panel card-pad w-full text-slate-700 border border-red-200 bg-red-50/80">
            <div className="font-medium text-red-900">Could not load call activity</div>
            <div className="text-sm font-medium text-red-800/90 mt-1">{error}</div>
          </div>
        ) : null}

        {!isBdeNameNotFoundError ? (
          <section aria-labelledby="call-summary-metrics-title" className="space-y-4">
            <h2 id="call-summary-metrics-title" className="sr-only">
              Call summary
            </h2>
            <div className="min-w-0 max-w-full rounded-2xl border border-border bg-gradient-to-br from-slate-50 via-white to-slate-100/70 p-4 sm:p-6 shadow-sm">
              <div className="min-w-0 space-y-6 sm:space-y-8">
                <div className={statSummaryGridClass}>
                  <StatCard
                    accent="assignedDaily"
                    icon={usesDefaultYesterday ? Target : CalendarDays}
                    title={dayAssignedTitle}
                    subtitle={daySubtitle}
                    value={dayAssignedDisplay ?? '—'}
                    loading={loading}
                  />
                  <StatCard
                    accent="totalYesterdayDone"
                    icon={History}
                    title={dayDoneTitle}
                    subtitle={daySubtitle}
                    value={dayDoneDisplay ?? '—'}
                    loading={loading}
                  />
                </div>
                {filterMode === 'week' ? (
                  <div className={statSummaryGridClass}>
                    <StatCard
                      accent="assignedWeekly"
                      icon={BarChart3}
                      title="Assigned weekly"
                      subtitle={weekCardsSubtitle || undefined}
                      value={assignedWeekDisplay ?? '—'}
                      loading={loading}
                    />
                    <StatCard
                      accent="totalWeeklyDone"
                      icon={CalendarCheck}
                      title="Calls done weekly"
                      subtitle={weekCardsSubtitle || undefined}
                      value={callsDoneWeekDisplay ?? '—'}
                      loading={loading}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {!error && !loading && entries.length === 0 ? (
          <div className="page-panel card-pad w-full page-lead text-center">
            No call-count entries yet for this user.
          </div>
        ) : null}

        {!error && rowsForTable.length > 0 ? (
          <div className="page-panel min-w-0 max-w-full overflow-hidden w-full">
            <div className="panel-header">
              <h2 className="panel-header-title">Daily snapshots</h2>
            </div>
            <div className="data-table-container">
              <table className="data-table w-full min-w-0 table-fixed">
                <colgroup>
                  <col style={{ width: '34%' }} />
                  <col style={{ width: '33%' }} />
                  <col style={{ width: '33%' }} />
                </colgroup>
                <thead>
                  <tr className="data-thead-row">
                    <th scope="col" className="data-th">
                      Date
                    </th>
                    <th scope="col" className="data-th text-right">
                      Actual day call count
                    </th>
                    <th scope="col" className="data-th text-right">
                      Assigned day call count
                    </th>
                  </tr>
                </thead>
                <tbody className="data-tbody">
                  {rowsForTable.map((row) => (
                    <tr key={row.date} className="data-tr">
                      <td className="data-td text-value tabular-nums">{row.date}</td>
                      <td className="data-td text-right font-normal text-on-surface tabular-nums">
                        {row.total_calls_done.toLocaleString()}
                      </td>
                      <td className="data-td text-right font-normal text-muted tabular-nums">
                        {row.assigned_calls.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
