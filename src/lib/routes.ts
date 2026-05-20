/** Full path to the BDE call-activity detail page (data from `/call-count-entries`). */
export function bdeCallActivityPath(userId: string, query?: { date?: string }): string {
  const base = `/call-targets/${userId}/calls`;
  const date = query?.date?.trim();
  if (!date) return base;
  return `${base}?date=${encodeURIComponent(date)}`;
}
