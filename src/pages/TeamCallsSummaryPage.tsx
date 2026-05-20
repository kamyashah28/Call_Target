import React from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import type { CallCount, CallCountEntriesItem, UserRecord } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { listCallCountEntries } from '../api/callCounts';
import { parseCallCountEntriesWeekPayload } from '../lib/callCountEntriesWeek';
import { findCallTargetForUser } from '../lib/userCallTarget';
import { sortRows, toggleSortState, type SortState } from '../lib/tableSort';
import { PaginationBar } from '../components/ui/PaginationBar';
import { SortableTh } from '../components/ui/SortableTh';
import { Spinner } from '../components/ui/Spinner';

interface TeamCallsSummaryPageProps {
  users: UserRecord[];
  callCounts: CallCount[];
  searchQuery?: string;
}

function toYmdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayYmdLocal(): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return toYmdLocal(now);
}

function yesterdayYmdLocal(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return toYmdLocal(d);
}

function fromYmdLocal(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(day)) return null;
  const dt = new Date(y, mo - 1, day);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== day) return null;
  dt.setHours(0, 0, 0, 0);
  return dt;
}

function teamCallActivityPath(userId: string, query?: { date?: string }): string {
  const base = `/team-calls/${userId}/calls`;
  const date = query?.date?.trim();
  if (!date) return base;
  return `${base}?date=${encodeURIComponent(date)}`;
}

function mondayStartOfWeekLocal(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  return x;
}

function fridayEndOfWeekLocal(monday: Date): Date {
  const x = new Date(monday);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() + 4);
  return x;
}

function formatPct(done: number, assigned: number | null | undefined): string {
  if (assigned == null || assigned <= 0) return '0%';
  return `${Math.round((done / assigned) * 100)}%`;
}

function formatNum(n: number | null | undefined): string {
  if (n == null) return '—';
  return n.toLocaleString();
}

function formatVariance(assigned: number | null | undefined, actual: number | null | undefined): string {
  if (assigned == null || actual == null) return '—';
  if (!Number.isFinite(assigned) || !Number.isFinite(actual)) return '—';
  const v = Math.round(actual - assigned);
  if (v === 0) return '0';
  return v > 0 ? `+${v}` : `${v}`;
}

function pctSortValue(pct: string): number | null {
  if (pct === '—' || !pct.trim()) return null;
  const n = Number.parseInt(pct.replace(/%/g, '').trim(), 10);
  return Number.isFinite(n) ? n : null;
}

type TeamSortKey =
  | 'name'
  | 'email'
  | 'assigned_daily'
  | 'actual_daily'
  | 'daily_pct'
  | 'daily_variance'
  | 'assigned_weekly'
  | 'actual_weekly'
  | 'weekly_pct'
  | 'weekly_variance';

interface TeamRow {
  userId: string;
  name: string;
  email: string;
  assignedDaily: number | null;
  doneDaily: number | null;
  dailyPct: string;
  assignedWeekly: number | null;
  doneWeekly: number | null;
  weeklyPct: string;
  loadError: boolean;
}

async function loadRowForUser(
  user: UserRecord,
  effectiveDayYmd: string,
  weekStartYmd: string,
  weekEndYmd: string,
  callCounts: CallCount[],
): Promise<TeamRow> {
  const bdeName = user.name.trim();
  const target = findCallTargetForUser(user, callCounts);
  const base: TeamRow = {
    userId: user.id,
    name: user.name.trim(),
    email: user.email.trim(),
    assignedDaily: target?.daily_calls ?? null,
    doneDaily: 0,
    dailyPct: '—',
    assignedWeekly: target?.weekly_calls ?? null,
    doneWeekly: 0,
    weeklyPct: '—',
    loadError: false,
  };

  try {
    const [dayRaw, weekRaw] = await Promise.all([
      listCallCountEntries({ bde_name: bdeName, date_value: effectiveDayYmd }),
      listCallCountEntries({ bde_name: bdeName, week_start: weekStartYmd, week_end: weekEndYmd }),
    ]);

    let dayAssigned: number | null = base.assignedDaily;
    let dayDone = 0;
    if (Array.isArray(dayRaw)) {
      const items = dayRaw as CallCountEntriesItem[];
      const yRow = items.find((r) => r.date === effectiveDayYmd) ?? null;
      dayDone = yRow?.total_calls_done ?? 0;
      dayAssigned = yRow ? yRow.assigned_calls : (target?.daily_calls ?? null);
    }

    const wp = parseCallCountEntriesWeekPayload(weekRaw);
    const weekDone = wp.weekToDateTotal;
    const weekAssigned = wp.weekAssigned ?? target?.weekly_calls ?? null;

    return {
      ...base,
      assignedDaily: dayAssigned,
      doneDaily: dayDone,
      dailyPct: formatPct(dayDone, dayAssigned),
      assignedWeekly: weekAssigned,
      doneWeekly: weekDone,
      weeklyPct: formatPct(weekDone, weekAssigned),
    };
  } catch {
    return { ...base, loadError: true };
  }
}

export const TeamCallsSummaryPage = ({ users, callCounts, searchQuery = '' }: TeamCallsSummaryPageProps) => {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [dateValueYmd, setDateValueYmd] = React.useState('');
  const [rangeError, setRangeError] = React.useState('');
  const [rows, setRows] = React.useState<TeamRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const [limit, setLimit] = React.useState(50);
  const [sort, setSort] = React.useState<SortState<TeamSortKey>>({ key: 'actual_daily', dir: 'desc' });

  const bdeUsers = React.useMemo(
    () =>
      users
        .filter((u) => u.role === 'user')
        .filter((u) => u.name.trim() && u.email.trim())
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users],
  );

  const filteredBdeUsers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bdeUsers;
    return bdeUsers.filter((u) => u.name.trim().toLowerCase().includes(q));
  }, [bdeUsers, searchQuery]);

  React.useEffect(() => {
    const raw = searchParams.get('date')?.trim() ?? '';
    if (raw && fromYmdLocal(raw)) {
      setDateValueYmd(raw);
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
    }
  }, [searchParams, setSearchParams]);

  const effectiveDayYmd = dateValueYmd.trim() || yesterdayYmdLocal();
  const fromPath = React.useMemo(() => `${location.pathname}${location.search}`, [location.pathname, location.search]);
  const usesDefaultYesterday = dateValueYmd.trim() === '';
  const dailyVarianceLabel = usesDefaultYesterday ? 'Yesterday variance' : 'Daily variance';

  const { weekStartYmd, weekEndYmd } = React.useMemo(() => {
    const base = fromYmdLocal(effectiveDayYmd) ?? fromYmdLocal(yesterdayYmdLocal())!;
    const mon = mondayStartOfWeekLocal(base);
    const fri = fridayEndOfWeekLocal(mon);
    return { weekStartYmd: toYmdLocal(mon), weekEndYmd: toYmdLocal(fri) };
  }, [effectiveDayYmd]);

  React.useEffect(() => {
    const today = fromYmdLocal(todayYmdLocal())!;
    const d = fromYmdLocal(effectiveDayYmd);
    if (!d) {
      setRangeError('Enter a valid date.');
      setRows([]);
      return;
    }
    if (d > today) {
      setRangeError('Future dates are not allowed.');
      setRows([]);
      return;
    }
    setRangeError('');

    if (filteredBdeUsers.length === 0) {
      setRows([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const next = await Promise.all(
          filteredBdeUsers.map((u) => loadRowForUser(u, effectiveDayYmd, weekStartYmd, weekEndYmd, callCounts)),
        );
        if (!cancelled) setRows(next);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [filteredBdeUsers, effectiveDayYmd, weekStartYmd, weekEndYmd, callCounts]);

  React.useEffect(() => {
    setOffset(0);
  }, [rows.length, limit, searchQuery, sort, effectiveDayYmd]);

  const sortedRows = React.useMemo(() => {
    return sortRows(rows, sort, (row) => {
      if (row.loadError) return null;
      if (!sort) return row.name;
      switch (sort.key) {
        case 'name':
          return row.name;
        case 'email':
          return row.email;
        case 'assigned_daily':
          return row.assignedDaily;
        case 'actual_daily':
          return row.doneDaily;
        case 'daily_pct':
          return pctSortValue(row.dailyPct);
        case 'daily_variance': {
          const a = row.assignedDaily;
          const d = row.doneDaily;
          if (a == null || d == null) return null;
          return d - a;
        }
        case 'assigned_weekly':
          return row.assignedWeekly;
        case 'actual_weekly':
          return row.doneWeekly;
        case 'weekly_pct':
          return pctSortValue(row.weeklyPct);
        case 'weekly_variance': {
          const a = row.assignedWeekly;
          const d = row.doneWeekly;
          if (a == null || d == null) return null;
          return d - a;
        }
        default:
          return row.name;
      }
    });
  }, [rows, sort]);

  const pagedRows = React.useMemo(
    () => sortedRows.slice(offset, offset + limit),
    [sortedRows, offset, limit],
  );

  const tableEmptyMessage = rangeError
    ? 'Check the date filter above.'
    : searchQuery.trim()
      ? 'No records found.'
      : 'No BDE users to show.';

  return (
    <div className="page-shell min-w-0 max-w-full">
      <div className="w-full min-w-0 max-w-6xl mx-auto space-y-4 md:space-y-6">
        <PageHeader
          title="Team call performance"
          subtitle="Filter by BDE name with the top search (same as Call Targets). Metrics use the date below and that week (Mon–Fri)."
        />

        <div className="page-panel card-pad w-full min-w-0 max-w-full">
          <div className="min-w-0 space-y-1">
            <div className="compact-label">Filters</div>
            <p className="page-highlight">
              Pick a date to load daily and weekly metrics for every user
              {usesDefaultYesterday ? ` (showing ${yesterdayYmdLocal()} as “yesterday”).` : ` (selected: ${effectiveDayYmd}).`}
            </p>
          </div>
          <label className="mt-5 block min-w-0 sm:max-w-md">
            <span className="block compact-label">Date</span>
            <input
              type="date"
              value={dateValueYmd}
              onChange={(e) => setDateValueYmd(e.target.value)}
              max={todayYmdLocal()}
              className="input-elevated mt-2"
            />
            <p className="form-help mt-2">
              Leave blank to use yesterday ({yesterdayYmdLocal()}) for daily and weekly figures.
            </p>
          </label>
          {rangeError ? <div className="mt-4 text-sm font-medium text-red-700">{rangeError}</div> : null}
        </div>

        <div
          className="page-panel relative min-w-0 max-w-full overflow-hidden w-full"
          aria-busy={loading}
        >
          <div className="md:hidden space-y-3 p-4 sm:p-5 border-b border-border md:border-b-0 bg-white">
            {loading ? (
              <div className="list-card-mobile page-lead">
                <span className="inline-flex items-center justify-center gap-3">
                  <Spinner size={18} label="Loading…" />
                  <span>Loading…</span>
                </span>
              </div>
            ) : sortedRows.length > 0 ? (
              pagedRows.map((row) => (
                <div key={row.userId} className="list-card-mobile">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={teamCallActivityPath(row.userId, { date: effectiveDayYmd })}
                        state={{ from: fromPath }}
                        className="block font-medium break-words rounded-lg -m-1 p-1 text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
                        aria-label={`Open call activity for ${row.name}`}
                        title={row.name}
                      >
                        {row.name}
                      </Link>
                      <div className="text-xs font-semibold text-slate-500 max-w-full [overflow-wrap:anywhere] break-words leading-snug">
                        {row.email}
                      </div>
                    </div>
                    <Link
                      to={teamCallActivityPath(row.userId, { date: effectiveDayYmd })}
                      state={{ from: fromPath }}
                      className="icon-btn shrink-0"
                      aria-label={`View call activity for ${row.name}`}
                      title="View call activity"
                    >
                      <Eye size={18} />
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Assigned daily</div>
                      <div className="text-2xl font-semibold text-slate-500 mt-1 tabular-nums">
                        {row.loadError ? '—' : formatNum(row.assignedDaily)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Actual daily</div>
                      <div className="text-2xl font-medium text-primary mt-1 tabular-nums">
                        {row.loadError ? '—' : formatNum(row.doneDaily)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Daily %</div>
                      <div className="text-2xl font-medium text-primary mt-1 tabular-nums">
                        {row.loadError ? '—' : row.dailyPct}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">{dailyVarianceLabel}</div>
                      <div className="text-2xl font-medium text-primary mt-1 tabular-nums">
                        {row.loadError ? '—' : formatVariance(row.assignedDaily, row.doneDaily)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Assigned weekly</div>
                      <div className="text-2xl font-semibold text-slate-500 mt-1 tabular-nums">
                        {row.loadError ? '—' : formatNum(row.assignedWeekly)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Actual weekly</div>
                      <div className="text-2xl font-medium text-slate-800 mt-1 tabular-nums">
                        {row.loadError ? '—' : formatNum(row.doneWeekly)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Weekly %</div>
                      <div className="text-2xl font-medium text-slate-800 mt-1 tabular-nums">
                        {row.loadError ? '—' : row.weeklyPct}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Weekly variance</div>
                      <div className="text-2xl font-medium text-slate-800 mt-1 tabular-nums">
                        {row.loadError ? '—' : formatVariance(row.assignedWeekly, row.doneWeekly)}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">{tableEmptyMessage}</div>
            )}
          </div>

          <div className="hidden min-w-0 md:block">
            <div className="data-table-container">
              <table className="data-table w-full min-w-0 table-fixed">
                <colgroup>
                  <col style={{ width: '3.5%' }} />
                  <col style={{ width: '11.5%' }} />
                  <col style={{ width: '17%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '8.5%' }} />
                  <col style={{ width: '8.5%' }} />
                </colgroup>
                <thead>
                  <tr className="data-thead-row [&>th]:align-bottom">
                    <th
                      scope="col"
                      className="data-th !px-0.5 !py-3 text-center min-w-0 overflow-hidden align-bottom"
                      aria-label="View details"
                    >
                      <span className="inline-flex justify-center w-full">
                        <Eye size={14} className="text-slate-400" strokeWidth={2} aria-hidden />
                      </span>
                    </th>
                    <SortableTh
                      label="Name"
                      columnKey="name"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-2 !py-3 min-w-0 overflow-hidden text-left align-bottom"
                      align="left"
                    />
                    <SortableTh
                      label="Email"
                      columnKey="email"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-2 !py-3 min-w-0 overflow-hidden text-left align-bottom"
                      align="left"
                    />
                    <SortableTh
                      label="Assigned daily"
                      title="Number of calls assigned for the selected day"
                      columnKey="assigned_daily"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                    <SortableTh
                      label="Actual daily"
                      title="Calls completed for the selected day"
                      columnKey="actual_daily"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                    <SortableTh
                      label="Daily %"
                      title="Daily completion vs assigned"
                      columnKey="daily_pct"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                    <SortableTh
                      label={dailyVarianceLabel}
                      title="Actual minus assigned (+ above target, − below target)"
                      columnKey="daily_variance"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                    <SortableTh
                      label="Assigned weekly"
                      title="Calls assigned for the week (Mon–Fri)"
                      columnKey="assigned_weekly"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                    <SortableTh
                      label="Actual weekly"
                      title="Calls completed week-to-date"
                      columnKey="actual_weekly"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                    <SortableTh
                      label="Weekly %"
                      title="Weekly completion vs assigned"
                      columnKey="weekly_pct"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                    <SortableTh
                      label="Weekly variance"
                      title="Actual weekly minus assigned weekly (+ above target, − below target)"
                      columnKey="weekly_variance"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th !px-1 !py-3 text-center min-w-0 overflow-hidden !text-[10px] !leading-snug !tracking-wide align-bottom"
                      align="center"
                      stacked
                    />
                  </tr>
                </thead>
                <tbody className="data-tbody">
                  {loading ? (
                    <tr>
                      <td colSpan={11} className="data-table-state-cell">
                        <span className="inline-flex items-center justify-center gap-3">
                          <Spinner size={18} label="Loading…" />
                          <span>Loading…</span>
                        </span>
                      </td>
                    </tr>
                  ) : sortedRows.length > 0 ? (
                    pagedRows.map((row) => (
                      <tr key={row.userId} className="data-tr">
                        <td className="data-td !px-1 !py-2 min-w-0 text-center align-top">
                          <Link
                            to={teamCallActivityPath(row.userId, { date: effectiveDayYmd })}
                            state={{ from: fromPath }}
                            className="icon-btn p-1 inline-flex"
                            aria-label={`View ${row.name}`}
                            title="View call activity"
                          >
                            <Eye size={14} />
                          </Link>
                        </td>
                        <td className="data-td !px-1.5 !py-2 min-w-0 align-top">
                          <Link
                            to={teamCallActivityPath(row.userId, { date: effectiveDayYmd })}
                            state={{ from: fromPath }}
                            className="block text-sm font-normal leading-snug text-primary break-words [overflow-wrap:anywhere] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 rounded-sm"
                            aria-label={`Open call activity for ${row.name}`}
                            title={row.name}
                          >
                            {row.name}
                          </Link>
                        </td>
                        <td className="data-td !px-1.5 !py-2 min-w-0 align-top">
                          <span className="block text-sm font-normal text-slate-700 leading-snug break-words [overflow-wrap:anywhere]">
                            {row.email}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-slate-500">
                            {row.loadError ? '—' : formatNum(row.assignedDaily)}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-[#00355f]">
                            {row.loadError ? '—' : formatNum(row.doneDaily)}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-[#00355f]">
                            {row.loadError ? '—' : row.dailyPct}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-[#00355f]">
                            {row.loadError ? '—' : formatVariance(row.assignedDaily, row.doneDaily)}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-slate-500">
                            {row.loadError ? '—' : formatNum(row.assignedWeekly)}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-slate-800">
                            {row.loadError ? '—' : formatNum(row.doneWeekly)}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-slate-800">
                            {row.loadError ? '—' : row.weeklyPct}
                          </span>
                        </td>
                        <td className="data-td !px-0.5 !py-2 min-w-0 max-w-0 text-center overflow-hidden align-middle">
                          <span className="block truncate tabular-nums text-sm font-normal text-slate-800">
                            {row.loadError ? '—' : formatVariance(row.assignedWeekly, row.doneWeekly)}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={11} className="data-table-state-cell" role="status" aria-live="polite">
                        {tableEmptyMessage}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {sortedRows.length > 0 ? (
            <PaginationBar
              offset={offset}
              limit={limit}
              onChangeOffset={setOffset}
              onChangeLimit={setLimit}
              totalCount={sortedRows.length}
              variant="tableFooter"
              rowsOptions={[50, 100, 150, 200]}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
