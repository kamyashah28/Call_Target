/** Local-calendar YYYY-MM-DD helpers (no UTC shift). */

export function toYmdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayYmdLocal(): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return toYmdLocal(now);
}

export function yesterdayYmdLocal(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return toYmdLocal(d);
}

export function fromYmdLocal(ymd: string): Date | null {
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

export function mondayStartOfWeekLocal(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  return x;
}

export function fridayEndOfWeekLocal(monday: Date): Date {
  const x = new Date(monday);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() + 4);
  return x;
}
