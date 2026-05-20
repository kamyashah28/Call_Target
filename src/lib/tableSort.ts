export type SortDir = 'asc' | 'desc';

export type SortState<K extends string = string> = { key: K; dir: SortDir } | null;

export function toggleSortState<K extends string>(current: SortState<K>, key: K): { key: K; dir: SortDir } {
  if (!current || current.key !== key) return { key, dir: 'asc' };
  return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
}

type Norm = { kind: 'null' } | { kind: 'num'; n: number } | { kind: 'str'; s: string };

function normalizeValue(v: string | number | null | undefined): Norm {
  if (v == null) return { kind: 'null' };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { kind: 'null' };
    return { kind: 'num', n: v };
  }
  const s = String(v).trim();
  if (!s) return { kind: 'null' };
  return { kind: 'str', s: s.toLowerCase() };
}

/** Compare two sortable values; empty/null sorts last. */
export function compareSortValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): number {
  const A = normalizeValue(a);
  const B = normalizeValue(b);
  if (A.kind === 'null' && B.kind === 'null') return 0;
  if (A.kind === 'null') return 1;
  if (B.kind === 'null') return -1;
  if (A.kind === 'num' && B.kind === 'num') return A.n - B.n;
  const sa = A.kind === 'num' ? String(A.n) : A.s;
  const sb = B.kind === 'num' ? String(B.n) : B.s;
  return sa.localeCompare(sb, undefined, { numeric: true, sensitivity: 'base' });
}

export function sortRows<T, K extends string>(
  rows: readonly T[],
  sort: SortState<K>,
  getValue: (row: T) => string | number | null | undefined,
): T[] {
  if (!sort || !rows.length) return [...rows];
  const mult = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((ra, rb) => mult * compareSortValues(getValue(ra), getValue(rb)));
}
