import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarCheck,
  ChevronDown,
  Download,
  History,
  Phone,
  PhoneForwarded,
  RefreshCw,
  Search,
  Target,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import type { CallCount, TotalCallDone } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { PaginationBar } from '../components/ui/PaginationBar';
import { SortableTh } from '../components/ui/SortableTh';
import { Spinner } from '../components/ui/Spinner';
import { StatCard, statSummaryGridClass, statSummaryGridClassTwoCol } from '../components/ui/StatCard';
import { sortRows, toggleSortState, type SortState } from '../lib/tableSort';

type DashboardSortKey = 'bde_name' | 'email' | 'daily' | 'weekly' | 'updated';

function UpdatedTimestampStack({
  at,
  align = 'end',
}: {
  at: string;
  align?: 'end' | 'start';
}) {
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return null;
  const dateFmt = new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const itemsClass = align === 'end' ? 'items-end' : 'items-start';
  return (
    <span className={`inline-flex flex-col gap-0 leading-tight tabular-nums ${itemsClass}`}>
      <span className="whitespace-nowrap">{dateFmt.format(d)}</span>
      <span className="whitespace-nowrap">{timeFmt.format(d)}</span>
    </span>
  );
}

interface DashboardProps {
  summaryCallCounts: CallCount[];
  filteredCallCounts: CallCount[];
  TotalCallCount?: TotalCallDone;
  searchQuery: string;
  isLoading: boolean;
  onRefresh: () => void;
  onExportCSV: () => void;
  selectedUserFilter?: string;
  onChangeUserFilter?: (name: string) => void;
  userFilterOptions?: Array<{ name: string; email: string }>;
  userEmailByName?: Record<string, string>;
  showPagination?: boolean;
  isAdmin?: boolean;
}

export const Dashboard = ({
  summaryCallCounts,
  TotalCallCount,
  filteredCallCounts,
  searchQuery,
  isLoading,
  onRefresh,
  onExportCSV,
  selectedUserFilter,
  onChangeUserFilter,
  userFilterOptions,
  userEmailByName,
  showPagination = true,
  isAdmin = true,
}: DashboardProps) => {
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(10);
  const [sort, setSort] = useState<SortState<DashboardSortKey>>(null);

  useEffect(() => {
    setOffset(0);
  }, [searchQuery, selectedUserFilter, filteredCallCounts.length, limit, sort]);

  const sortedCallCounts = useMemo(() => {
    if (!sort) {
      const msFor = (v: string) => {
        const ms = Date.parse(v || '');
        return Number.isFinite(ms) ? ms : -Infinity;
      };
      return [...filteredCallCounts].sort((a, b) => msFor(b.created_at) - msFor(a.created_at));
    }

    return sortRows(filteredCallCounts, sort, (row) => {
      switch (sort?.key) {
        case 'bde_name':
          return row.bde_name;
        case 'email':
          return userEmailByName?.[row.bde_name.trim().toLowerCase()] ?? '';
        case 'daily':
          return row.daily_calls;
        case 'weekly':
          return row.weekly_calls;
        case 'updated':
          return row.updated_at ?? '';
        default:
          return '';
      }
    });
  }, [filteredCallCounts, sort, userEmailByName]);

  const pagedCallCounts = useMemo(() => {
    if (!showPagination) return sortedCallCounts;
    return sortedCallCounts.slice(offset, offset + limit);
  }, [sortedCallCounts, offset, limit, showPagination]);

  const totalDailyAssigned = summaryCallCounts.reduce((sum, r) => sum + r.daily_calls, 0);
  const totalWeeklyAssigned = summaryCallCounts.reduce((sum, r) => sum + r.weekly_calls, 0);

  const highestDailyAssigned = Math.max(...summaryCallCounts.map(r => r.daily_calls), 0);
  const highestWeeklyAssigned = Math.max(...summaryCallCounts.map(r => r.weekly_calls), 0);

  // Use data from /total-call-done API (admin only)
  const totalWeeklyDone = TotalCallCount?.total_weekly_calls_done ?? 0;
  const totalYesterdayDone = TotalCallCount?.total_calls_done_yesterday ?? 0;

  const highestWeeklyDoneUser = TotalCallCount?.highest_weekly_call_done_bde_user || '—';
  const highestWeeklyDoneCount = TotalCallCount?.highest_weekly_call_done_bde_user_call_count ?? 0;

  const highestYesterdayDoneUser = TotalCallCount?.highest_yesterday_call_done_bde_user || '—';
  const highestYesterdayDoneCount = TotalCallCount?.highest_yesterday_call_done_bde_user_call_count ?? 0;

  const numOrZero = (v: unknown) => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const totalCallsAllExtYesterday = numOrZero(TotalCallCount?.total_calls_by_all_ext_yesterday);
  const totalCallsAllExtWeekly = numOrZero(TotalCallCount?.total_calls_by_all_ext_weekly);
  const diffAllExtActYesterday = numOrZero(TotalCallCount?.difference_bet_all_ext_act_yesterday);
  const diffAllExtActWeekly = numOrZero(TotalCallCount?.difference_bet_all_ext_act_weekly);

  const formatSignedInt = (n: number) =>
    n === 0 ? '0' : `${n > 0 ? '+' : ''}${Math.trunc(n).toLocaleString()}`;

  const summaryGridCols = isAdmin ? statSummaryGridClass : statSummaryGridClassTwoCol;

  return (
    <div className="page-shell min-w-0 max-w-full">
      <PageHeader
        title="Dashboard"
        subtitle={
          isAdmin
            ? 'Overview of assigned targets, completions, and recent activity.'
            : 'Your assigned targets and recent activity.'
        }
      />

      <section aria-labelledby="metrics-summary-title" className="space-y-4">
        <h2 id="metrics-summary-title" className="sr-only">Summary</h2>

        <div className="min-w-0 max-w-full rounded-2xl border border-border bg-gradient-to-br from-slate-50 via-white to-slate-100/70 p-3 sm:p-4 shadow-sm">
          <div className="min-w-0 space-y-4 sm:space-y-5">
            <div className={summaryGridCols}>
              <StatCard
                accent="assignedDaily"
                icon={Target}
                title="TOTAL DAILY CALL TO BE DONE"
                value={totalDailyAssigned.toLocaleString()}
              />
              <StatCard
                accent="assignedWeekly"
                icon={BarChart3}
                title="TOTAL WEEKLY CALL TO BE DONE"
                value={totalWeeklyAssigned.toLocaleString()}
              />
              {isAdmin ? (
                <>
                  <StatCard
                    accent="daily"
                    icon={Phone}
                    title="HIGHEST DAILY CALL ASSIGNED"
                    value={highestDailyAssigned.toLocaleString()}
                    subtitle={highestDailyAssigned > 0 ? `BDE Name: ${summaryCallCounts.sort((a, b) => b.daily_calls - a.daily_calls)[0]?.bde_name || '—'}` : "Max daily target"}
                  />
                  <StatCard
                    accent="weekly"
                    icon={TrendingUp}
                    title="HIGHEST WEEKLY CALL ASSIGNED"
                    value={highestWeeklyAssigned.toLocaleString()}
                    subtitle={highestWeeklyAssigned > 0 ? `BDE Name: ${summaryCallCounts.sort((a, b) => b.weekly_calls - a.weekly_calls)[0]?.bde_name || '—'}` : "Max weekly target"}
                  />
                </>
              ) : null}
            </div>

            <div className={summaryGridCols}>
              <StatCard
                accent="totalYesterdayDone"
                icon={History}
                title="TOTAL DONE YESTERDAY CALL"
                value={totalYesterdayDone.toLocaleString()}
              />
              <StatCard
                accent="totalWeeklyDone"
                icon={CalendarCheck}
                title="TOTAL DONE WEEKLY CALL"
                value={totalWeeklyDone.toLocaleString()}
              />
              {isAdmin ? (
                <>
                  <StatCard
                    accent="yesterday"
                    icon={Trophy}
                    title="HIGHEST DONE YESTERDAY CALL"
                    value={highestYesterdayDoneCount.toLocaleString()}
                    subtitle={highestYesterdayDoneUser !== '—' ? `BDE Name: ${highestYesterdayDoneUser}` : "undefined"}
                  />
                  <StatCard
                    accent="peak"
                    icon={Trophy}
                    title="HIGHEST DONE THIS WEEK CALL"
                    value={highestWeeklyDoneCount.toLocaleString()}
                    subtitle={highestWeeklyDoneUser !== '—' ? `BDE Name: ${highestWeeklyDoneUser}` : "undefined"}
                  />
                </>
              ) : null}
            </div>

            {isAdmin ? (
              <div className={summaryGridCols}>
                <StatCard
                  accent="extCallsYesterday"
                  icon={PhoneForwarded}
                  title="TOTAL CALLS BY ALL EXT (YESTERDAY)"
                  value={Math.trunc(totalCallsAllExtYesterday).toLocaleString()}
                />
                <StatCard
                  accent="extCallsWeekly"
                  icon={BarChart3}
                  title="TOTAL CALLS BY ALL EXT (WEEKLY)"
                  value={Math.trunc(totalCallsAllExtWeekly).toLocaleString()}
                />
                <StatCard
                  accent="extDiffYesterday"
                  icon={ArrowLeftRight}
                  title="DIFF. ALL EXT VS ACTUAL (YESTERDAY)"
                  value={formatSignedInt(diffAllExtActYesterday)}
                />
                <StatCard
                  accent="extDiffWeekly"
                  icon={ArrowLeftRight}
                  title="DIFF. ALL EXT VS ACTUAL (WEEKLY)"
                  value={formatSignedInt(diffAllExtActWeekly)}
                />
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* <section aria-labelledby="recent-title" className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between min-w-0">
          <div className="min-w-0">
            <h2 id="recent-title" className="section-title">Call Targets</h2>
            <p className="section-subtitle mt-1">Sort, filter, and export the call target list.</p>
          </div>
          <div className="flex min-w-0 flex-col sm:flex-row sm:flex-wrap sm:items-stretch gap-3 lg:justify-end">
            {onChangeUserFilter && userFilterOptions?.length ? (
              <div className="relative w-full sm:w-[300px]">
                <select
                  value={selectedUserFilter ?? 'all'}
                  onChange={(e) => onChangeUserFilter(e.target.value)}
                  className="h-11 w-full appearance-none pl-3 pr-10 rounded-xl bg-white border border-border text-sm text-slate-700 shadow-sm hover:bg-surface-muted transition-all outline-none focus:ring-4 focus:ring-primary/10"
                  aria-label="Filter dashboard by user"
                >
                  <option value="all">All users</option>
                  {userFilterOptions.map((user) => (
                    <option key={user.email} value={user.email}>
                      {user.name} ({user.email})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
              </div>
            ) : null}
            <button
              onClick={onRefresh}
              className="btn btn-md btn-secondary w-full sm:w-auto"
              disabled={isLoading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
            <button
              onClick={onExportCSV}
              className="btn btn-md btn-primary w-full sm:w-auto"
              disabled={isLoading}
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </div>

        <div className="page-panel min-w-0 max-w-full overflow-hidden" aria-busy={isLoading}>
          <div className="md:hidden space-y-3 p-4 sm:p-5 border-b border-border md:border-b-0 bg-white rounded-2xl">
            {isLoading ? (
              <div className="p-5 bg-surface-muted/80 border border-border rounded-2xl page-lead">
                <span className="inline-flex items-center justify-center gap-3">
                  <Spinner size={18} label="Loading…" />
                  <span>Loading…</span>
                </span>
              </div>
            ) : pagedCallCounts.length ? (
              pagedCallCounts.map((row) => (
                <div key={row.id} className="list-card-mobile">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-primary truncate">{row.bde_name}</div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {userEmailByName?.[row.bde_name.trim().toLowerCase()] ?? '—'}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 space-y-0.5">
                        <div>Updated:</div>
                        {row.updated_at && Number.isFinite(Date.parse(row.updated_at)) ? (
                          <UpdatedTimestampStack at={row.updated_at} align="start" />
                        ) : (
                          '—'
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Daily</div>
                      <div className="text-2xl font-medium text-[#00355f] mt-1">{row.daily_calls}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-surface-muted border border-border">
                      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-widest">Weekly</div>
                      <div className="text-2xl font-medium text-slate-800 mt-1">{row.weekly_calls}</div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 bg-surface-muted/80 border border-border rounded-2xl text-center">
                <div className="flex flex-col items-center gap-3 text-slate-400" role="status" aria-live="polite">
                  <Search size={44} strokeWidth={1} aria-hidden="true" />
                  <p className="text-sm font-medium">
                    {searchQuery.trim() ? 'No records found.' : 'No call targets yet.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-2 hidden min-w-0 w-full md:block">
            <div className="data-table-container">
              <table className="data-table w-full min-w-0 table-fixed">
                <colgroup>
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '32%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '26%' }} />
                </colgroup>
                <thead>
                  <tr className="data-thead-row">
                    <SortableTh
                      label="BDE Name"
                      columnKey="bde_name"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th"
                    />
                    <SortableTh
                      label="Email"
                      columnKey="email"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th"
                    />
                    <SortableTh
                      label="Daily Calls"
                      columnKey="daily"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th"
                      align="center"
                    />
                    <SortableTh
                      label="Weekly Calls"
                      columnKey="weekly"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th"
                      align="center"
                    />
                    <SortableTh
                      label="Updated"
                      columnKey="updated"
                      activeKey={sort?.key ?? null}
                      direction={sort?.dir ?? null}
                      onSort={(key) => setSort((prev) => toggleSortState(prev, key))}
                      className="data-th"
                      align="right"
                    />
                  </tr>
                </thead>
                <tbody className="data-tbody">
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="data-table-state-cell py-10 lg:py-14">
                        <span className="inline-flex items-center justify-center gap-3">
                          <Spinner size={18} label="Loading…" />
                          <span>Loading…</span>
                        </span>
                      </td>
                    </tr>
                  ) : pagedCallCounts.length ? (
                    pagedCallCounts.map((row) => (
                      <tr key={row.id} className="data-tr">
                        <td className="data-td min-w-0">
                          <div className="break-words text-value">{row.bde_name}</div>
                        </td>
                        <td className="data-td min-w-0 page-lead">
                          <span className="break-all">{userEmailByName?.[row.bde_name.trim().toLowerCase()] ?? '—'}</span>
                        </td>
                        <td className="data-td text-center tabular-nums">
                          <span className="text-sm font-medium text-primary">{row.daily_calls}</span>
                        </td>
                        <td className="data-td text-center tabular-nums">
                          <span className="text-sm font-semibold text-on-surface">{row.weekly_calls}</span>
                        </td>
                        <td className="data-td min-w-0 text-right text-xs font-semibold text-muted tabular-nums">
                          {row.updated_at && Number.isFinite(Date.parse(row.updated_at)) ? (
                            <UpdatedTimestampStack at={row.updated_at} />
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="data-table-state-cell">
                        <div className="flex flex-col items-center gap-3 text-slate-400" role="status" aria-live="polite">
                          <Search size={48} strokeWidth={1} aria-hidden="true" />
                          <p className="text-sm font-semibold text-slate-500">
                            {searchQuery.trim() ? 'No records found.' : 'No call targets yet.'}
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {showPagination && sortedCallCounts.length > 0 ? (
            <PaginationBar
              offset={offset}
              limit={limit}
              onChangeOffset={setOffset}
              onChangeLimit={setLimit}
              totalCount={sortedCallCounts.length}
              variant="tableFooter"
            />
          ) : null}
        </div>
      </section> */}
    </div>
  );
};
