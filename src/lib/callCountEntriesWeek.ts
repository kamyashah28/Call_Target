import type { CallCountEntriesItem } from '../types';

function coerceFiniteNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Unwrap common API envelopes. */
function unwrapPayload(raw: unknown): unknown {
  if (isRecord(raw) && 'data' in raw) return raw.data;
  return raw;
}

function mapToItems(rows: Record<string, unknown>[]): CallCountEntriesItem[] {
  return rows.map((r) => ({
    date: String(r.date ?? ''),
    assigned_calls: coerceFiniteNumber(r.assigned_calls) ?? 0,
    total_calls_done: coerceFiniteNumber(r.total_calls_done) ?? 0,
    bde_name: String(r.bde_name ?? ''),
  }));
}

function latestRow(rows: Record<string, unknown>[]): Record<string, unknown> | null {
  return rows.reduce<Record<string, unknown> | null>((best, r) => {
    const d = String(r.date ?? '');
    const bd = String(best?.date ?? '');
    return !best || d > bd ? r : best;
  }, null);
}

export function parseCallCountEntriesWeekPayload(raw: unknown): {
  weekToDateTotal: number;
  weekAssigned?: number;
  weekDateRange: string;
  items: CallCountEntriesItem[];
} {
  const body = unwrapPayload(raw);

  if (Array.isArray(body)) {
    const rows = body.filter(isRecord);
    const items = mapToItems(rows);
    const latest = latestRow(rows);
    const weeklyFromRow = latest ? coerceFiniteNumber(latest.total_calls_done_weekly) : undefined;
    const assignedFromRow = latest ? coerceFiniteNumber(latest.assigned_calls_weekly) : undefined;
    const sumDaily = items.reduce((s, i) => s + i.total_calls_done, 0);
    const weekToDateTotal = weeklyFromRow ?? sumDaily;
    const weekAssigned = assignedFromRow;
    const wdr =
      (latest && typeof latest.week_date_range === 'string' && latest.week_date_range.trim()) || '';
    return { weekToDateTotal, weekAssigned, weekDateRange: wdr, items };
  }

  if (!isRecord(body)) {
    return { weekToDateTotal: 0, weekDateRange: '', items: [] };
  }

  const itemsList: unknown[] = Array.isArray(body.items)
    ? body.items
    : (['items', 'data', 'rows', 'records', 'entries'] as const)
      .map((k) => body[k])
      .find((v): v is unknown[] => Array.isArray(v)) ?? [];
  const itemsRaw = itemsList.filter(isRecord);
  const items = mapToItems(itemsRaw);
  const latest = latestRow(itemsRaw);

  const topDone = coerceFiniteNumber(
    body.total_calls_done_weekly ?? body.total_weekly_calls_done ?? body.weekly_calls_done,
  );
  const topAssigned = coerceFiniteNumber(body.assigned_calls_weekly ?? body.weekly_assigned);
  const topRange =
    typeof body.week_date_range === 'string' && body.week_date_range.trim()
      ? body.week_date_range.trim()
      : '';

  const weeklyFromLatest = latest ? coerceFiniteNumber(latest.total_calls_done_weekly) : undefined;
  const assignedFromLatest = latest ? coerceFiniteNumber(latest.assigned_calls_weekly) : undefined;
  const sumDaily = items.reduce((s, i) => s + i.total_calls_done, 0);

  const weekToDateTotal = topDone ?? weeklyFromLatest ?? sumDaily;
  const weekAssigned = topAssigned ?? assignedFromLatest;
  const fromLatestRange =
    latest && typeof latest.week_date_range === 'string' && latest.week_date_range.trim()
      ? String(latest.week_date_range).trim()
      : '';

  const weekDateRange = topRange || fromLatestRange;

  return { weekToDateTotal, weekAssigned, weekDateRange, items };
}
