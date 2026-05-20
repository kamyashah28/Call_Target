import type { BdeCallStatsResult } from '../types';

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function toRows(raw: unknown): Record<string, unknown>[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : isRecord(raw)
      ? (['items', 'data', 'results', 'entries', 'rows', 'records'] as const)
        .map((k) => raw[k])
        .find((v): v is unknown[] => Array.isArray(v)) ?? []
      : [];
  return list.filter(isRecord);
}

function startOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function mondayStartOfWeekLocal(d: Date): Date {
  const x = startOfLocalDay(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  return x;
}

function parseCalendarDateString(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

function parseRowDate(row: Record<string, unknown>): Date | null {
  const keys = ['call_date', 'date', 'day', 'created_at', 'updated_at', 'call_at', 'timestamp', 'logged_at'];
  for (const k of keys) {
    const v = row[k];
    if (v == null) continue;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim())) {
      const cal = parseCalendarDateString(v);
      if (cal) return cal;
    }
    if (typeof v === 'string' || typeof v === 'number') {
      const d = new Date(v);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  return null;
}

function rowCallCount(row: Record<string, unknown>): number {
  const keys = ['calls', 'call_count', 'count', 'total_calls', 'num_calls', 'quantity'];
  for (const k of keys) {
    const v = row[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return Math.floor(v);
    if (typeof v === 'string' && /^\d+$/.test(v)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) return Math.floor(n);
    }
  }
  return 1;
}

function isCallCountSnapshotRow(r: Record<string, unknown>): boolean {
  return typeof r.date === 'string' && typeof r.total_calls_done === 'number';
}

function num(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return Math.max(0, Math.floor(v));
}

function statsFromSnapshotRows(rows: Record<string, unknown>[]): BdeCallStatsResult {
  const now = new Date();
  const yesterdayStart = startOfLocalDay(now);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);

  const weekStart = mondayStartOfWeekLocal(now);
  const todayStart = startOfLocalDay(now);

  let yesterdayBest: Record<string, unknown> | null = null;
  const inWeek: Record<string, unknown>[] = [];

  for (const item of rows) {
    if (!isCallCountSnapshotRow(item)) continue;
    const day = parseCalendarDateString(String(item.date));
    if (!day) continue;
    const dayStart = startOfLocalDay(day);

    if (dayStart.getTime() === yesterdayStart.getTime()) {
      const id = Number(item.id);
      const bestId = yesterdayBest ? Number(yesterdayBest.id) : -Infinity;
      if (!yesterdayBest || (Number.isFinite(id) && id >= bestId)) yesterdayBest = item;
    }

    if (dayStart >= weekStart && dayStart <= todayStart) inWeek.push(item);
  }

  let weekPick: Record<string, unknown> | null = null;
  for (const item of inWeek) {
    if (!weekPick) {
      weekPick = item;
      continue;
    }
    const da = String(item.date);
    const db = String(weekPick.date);
    if (da > db) weekPick = item;
    else if (da === db && Number(item.id) > Number(weekPick.id)) weekPick = item;
  }

  const yesterdayTotal = yesterdayBest ? num(yesterdayBest.total_calls_done) ?? 0 : 0;
  const yesterdayAssigned = yesterdayBest ? num(yesterdayBest.assigned_calls) : undefined;

  const weekToDateTotal = weekPick ? num(weekPick.total_calls_done_weekly) ?? 0 : 0;
  const weekAssigned = weekPick ? num(weekPick.assigned_calls_weekly) : undefined;
  const weekDateRange = weekPick && typeof weekPick.week_date_range === 'string' ? weekPick.week_date_range : undefined;

  return {
    yesterdayTotal,
    weekToDateTotal,
    yesterdayAssigned,
    weekAssigned,
    weekDateRange,
  };
}

export function bdeCallStatsFromResponse(raw: unknown): BdeCallStatsResult {
  const rows = toRows(raw);

  if (rows.length > 0 && rows.every((r) => isCallCountSnapshotRow(r))) {
    return statsFromSnapshotRows(rows);
  }

  if (isRecord(raw) && !Array.isArray(raw)) {
    const y =
      raw.yesterday_total ??
      raw.calls_yesterday ??
      raw.total_calls_yesterday ??
      raw.yesterday_calls ??
      raw.calls_done_yesterday;
    const w =
      raw.week_total ??
      raw.week_to_date_total ??
      raw.total_weekly_calls ??
      raw.weekly_calls_done ??
      raw.calls_this_week;
    if (typeof y === 'number' && typeof w === 'number' && Number.isFinite(y) && Number.isFinite(w)) {
      return {
        yesterdayTotal: Math.max(0, Math.floor(y)),
        weekToDateTotal: Math.max(0, Math.floor(w)),
      };
    }
  }

  const now = new Date();
  const yStart = startOfLocalDay(now);
  yStart.setDate(yStart.getDate() - 1);

  const weekStart = mondayStartOfWeekLocal(now);
  const todayStart = startOfLocalDay(now);

  let yesterdayTotal = 0;
  let weekToDateTotal = 0;

  for (const item of rows) {
    const d = parseRowDate(item);
    const c = rowCallCount(item);
    if (!d || c <= 0) continue;
    const dayStart = startOfLocalDay(d);
    if (dayStart.getTime() === yStart.getTime()) yesterdayTotal += c;
    if (dayStart >= weekStart && dayStart <= todayStart) weekToDateTotal += c;
  }

  return { yesterdayTotal, weekToDateTotal };
}
