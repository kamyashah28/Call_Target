export function firstMessageLine(message: string): string {
  const first = message
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  return first || 'Request failed.';
}

export function normalizeKey(v: string): string {
  return v.trim().toLowerCase();
}

export function displayMailRouting(value: string | null | undefined): string {
  const t = value?.trim();
  return t ? t : '';
}

