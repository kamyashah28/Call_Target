import React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

/** Page indices for buttons; 'gap' renders an ellipsis (non-interactive). */
function buildPageList(currentPage: number, totalPages: number): Array<number | 'gap'> {
  if (totalPages <= 1) return [];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set<number>();
  pages.add(1);
  pages.add(totalPages);
  for (let p = currentPage - 1; p <= currentPage + 1; p++) {
    if (p >= 1 && p <= totalPages) pages.add(p);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  const out: Array<number | 'gap'> = [];
  let prev = 0;
  for (const p of sorted) {
    if (prev && p - prev > 1) out.push('gap');
    out.push(p);
    prev = p;
  }
  return out;
}

const pageBtnBase =
  'h-9 min-w-9 px-2.5 rounded-lg border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15 disabled:opacity-45 disabled:pointer-events-none';
const pageBtnIdle = 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300';
const pageBtnActive = 'bg-primary text-primary-foreground border-primary shadow-sm';

const iconNavBtn =
  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15 disabled:opacity-45 disabled:pointer-events-none';

export function PaginationBar(props: {
  offset: number;
  limit: number;
  onChangeOffset: (nextOffset: number) => void;
  onChangeLimit?: (nextLimit: number) => void;
  totalCount: number | null;
  loadedCount?: number;
  hasMore?: boolean;
  isLoading?: boolean;
  rowsOptions?: number[];
  variant?: 'standalone' | 'tableFooter';
}) {
  const {
    offset,
    limit,
    onChangeOffset,
    onChangeLimit,
    totalCount,
    loadedCount,
    hasMore,
    isLoading,
    rowsOptions = [10, 25, 50, 100],
    variant = 'standalone',
  } = props;

  const rowsSelectId = React.useId();

  const totalKnown = typeof totalCount === 'number';
  const totalNum = totalKnown ? totalCount : null;

  if (totalKnown && totalCount === 0) {
    return null;
  }

  const page = Math.floor(offset / limit) + 1;
  const totalPages = totalNum !== null ? Math.max(1, Math.ceil(totalNum / limit)) : null;
  const pageItems = totalPages && totalPages > 1 ? buildPageList(page, totalPages) : [];

  /** Rows on this page: explicit loaded count, or derive from total+offset+limit for client-side pages. */
  const rowsOnThisPage =
    loadedCount !== undefined
      ? Math.max(0, loadedCount)
      : totalNum !== null && totalNum > 0
        ? Math.max(0, Math.min(limit, totalNum - offset))
        : 0;

  const rangeStart = rowsOnThisPage > 0 ? offset + 1 : 0;
  const rangeEnd = rowsOnThisPage > 0 ? offset + rowsOnThisPage : 0;

  const canPrev = offset > 0;
  const canNext = totalNum !== null ? offset + limit < totalNum : typeof hasMore === 'boolean' ? hasMore : true;
  const canLast = totalNum !== null && totalPages && totalPages > 1 ? offset + limit < totalNum : false;

  const showNumberedPages = Boolean(totalPages && totalPages > 1);

  const totalLabel = totalNum !== null ? totalNum.toLocaleString() : null;
  const rangeText =
    rowsOnThisPage > 0 ? `${rangeStart.toLocaleString()}–${rangeEnd.toLocaleString()}` : '—';

  const shellClass =
    variant === 'tableFooter'
      ? 'border-t border-slate-100 bg-gradient-to-b from-slate-50/90 to-white px-4 py-4 sm:px-6 sm:py-4'
      : 'card card-pad';

  return (
    <div className={shellClass} role="navigation" aria-label="Table pagination">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center xl:justify-start sm:gap-x-6 sm:gap-y-2">
          <p className="text-sm text-slate-600 text-center sm:text-left">
            {totalKnown ? (
              <>
                <span className="font-semibold text-slate-500">Showing </span>
                <span className="font-medium text-slate-900 tabular-nums">{rangeText}</span>
                <span className="font-semibold text-slate-500"> of </span>
                <span className="font-medium text-slate-900 tabular-nums">{totalLabel}</span>
                <span className="font-semibold text-slate-400"> results</span>
              </>
            ) : (
              <>
                <span className="font-semibold text-slate-500">Rows </span>
                <span className="font-medium text-slate-900 tabular-nums">{rangeText}</span>
                <span className="font-semibold text-slate-400"> on this page</span>
                {hasMore === true ? (
                  <span className="font-semibold text-slate-400"> · more may be available</span>
                ) : null}
              </>
            )}
          </p>

          {onChangeLimit ? (
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <label htmlFor={rowsSelectId} className="text-xs font-medium uppercase tracking-widest text-slate-400 shrink-0">
                Per page
              </label>
              <div className="relative">
                <select
                  id={rowsSelectId}
                  value={limit}
                  onChange={(e) => onChangeLimit(Number(e.target.value))}
                  className="h-9 min-w-[5.5rem] appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-sm font-normal text-slate-800 shadow-sm transition-colors hover:border-slate-300 focus:outline-none focus:ring-4 focus:ring-primary/10"
                  aria-label="Rows per page"
                  disabled={isLoading}
                >
                  {rowsOptions.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-center xl:justify-end sm:gap-2">
          <div className="flex flex-wrap items-center justify-center gap-1 xl:justify-end">
            {showNumberedPages ? (
              <>
                <button
                  type="button"
                  onClick={() => onChangeOffset(0)}
                  className={iconNavBtn}
                  disabled={!canPrev || isLoading}
                  aria-label="First page"
                >
                  <ChevronsLeft size={18} strokeWidth={2.25} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeOffset(Math.max(offset - limit, 0))}
                  className={iconNavBtn}
                  disabled={!canPrev || isLoading}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={18} strokeWidth={2.25} aria-hidden />
                </button>
                <span className="mx-1 flex items-center gap-1 md:hidden" aria-live="polite">
                  <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium tabular-nums text-slate-800">
                    {page} / {totalPages}
                  </span>
                </span>
                <div className="hidden md:flex items-center gap-1">
                  {pageItems.map((item, idx) =>
                    item === 'gap' ? (
                      <span
                        key={`gap-${idx}`}
                        className="flex h-9 w-8 items-center justify-center text-sm font-normal text-slate-400 select-none"
                        aria-hidden
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => onChangeOffset((item - 1) * limit)}
                        className={`${pageBtnBase} ${item === page ? pageBtnActive : pageBtnIdle}`}
                        disabled={isLoading}
                        aria-label={`Go to page ${item}`}
                        aria-current={item === page ? 'page' : undefined}
                      >
                        {item}
                      </button>
                    ),
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onChangeOffset(canNext ? offset + limit : offset)}
                  className={iconNavBtn}
                  disabled={!canNext || isLoading}
                  aria-label="Next page"
                >
                  <ChevronRight size={18} strokeWidth={2.25} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeOffset(Math.max((totalPages! - 1) * limit, 0))}
                  className={iconNavBtn}
                  disabled={!canLast || isLoading}
                  aria-label="Last page"
                >
                  <ChevronsRight size={18} strokeWidth={2.25} aria-hidden />
                </button>
              </>
            ) : !totalKnown ? (
              <>
                <button
                  type="button"
                  onClick={() => onChangeOffset(Math.max(offset - limit, 0))}
                  className={iconNavBtn}
                  disabled={!canPrev || isLoading}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={18} strokeWidth={2.25} aria-hidden />
                </button>
                <span
                  className="min-w-[4.5rem] rounded-lg bg-slate-100 px-3 py-1.5 text-center text-sm font-medium tabular-nums text-slate-800"
                  aria-live="polite"
                >
                  Page {page}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeOffset(canNext ? offset + limit : offset)}
                  className={iconNavBtn}
                  disabled={!canNext || isLoading}
                  aria-label="Next page"
                >
                  <ChevronRight size={18} strokeWidth={2.25} aria-hidden />
                </button>
              </>
            ) : (
              <span className="px-2 text-sm font-semibold text-slate-500 tabular-nums" aria-live="polite">
                Page {page}
                {totalPages ? ` of ${totalPages}` : ''}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
