import type {
  CallCount,
  CallCountCreate,
  CallCountUpdate,
  CallCountEntriesItem,
  CallCountEntriesWeekResponse,
  TotalCallDone,
} from '../types';
import { API_BASE_URL } from './config';
import { fetchJson } from './http';

export function listCallCounts(): Promise<CallCount[]> {
  return fetchJson<CallCount[]>(`${API_BASE_URL}/call-counts`);
}

export function getCallCount(itemId: number): Promise<CallCount> {
  return fetchJson<CallCount>(`${API_BASE_URL}/call-counts/${itemId}`);
}

export function createCallCount(input: CallCountCreate): Promise<CallCount> {
  return fetchJson<CallCount>(`${API_BASE_URL}/call-counts`, {
    method: 'POST',
    json: input,
  });
}

export function updateCallCount(itemId: number, input: CallCountUpdate): Promise<CallCount> {
  return fetchJson<CallCount>(`${API_BASE_URL}/call-counts/${itemId}`, {
    method: 'PUT',
    json: input,
  });
}

export function deleteCallCount(itemId: number): Promise<void> {
  return fetchJson<void>(`${API_BASE_URL}/call-counts/${itemId}`, {
    method: 'DELETE',
  });
}

export function getTotalCallDone(): Promise<TotalCallDone> {
  return fetchJson<TotalCallDone>(`${API_BASE_URL}/total-call-done`);
}

export interface ListCallCountEntriesParams {
  /** Prefer this, since the backend now supports bde_name filters. */
  bde_name?: string;
  /** Legacy filter (keep for compatibility if the backend still supports it). */
  bde_user_id?: number;
  /** Fetch a specific calendar date (YYYY-MM-DD). */
  date_value?: string;
  /** Fetch a date range (YYYY-MM-DD). */
  week_start?: string;
  week_end?: string;
}

/** GET /call-count-entries — daily snapshot rows (auth via Bearer token). */
export function listCallCountEntries(
  params: ListCallCountEntriesParams,
): Promise<CallCountEntriesWeekResponse | CallCountEntriesItem[]> {
  const q = new URLSearchParams();
  if (params.bde_user_id != null) q.set('bde_user_id', String(params.bde_user_id));
  if (params.bde_name) q.set('bde_name', params.bde_name);
  if (params.date_value) q.set('date_value', params.date_value);
  if (params.week_start) q.set('week_start', params.week_start);
  if (params.week_end) q.set('week_end', params.week_end);
  return fetchJson<CallCountEntriesWeekResponse | CallCountEntriesItem[]>(
    `${API_BASE_URL}/call-count-entries?${q.toString()}`,
  );
}
