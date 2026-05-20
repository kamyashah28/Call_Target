export class HttpError extends Error {
  status: number;
  data: unknown;
  redirectedToLogin: boolean;

  constructor(message: string, status: number, data: unknown, redirectedToLogin = false) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.data = data;
    this.redirectedToLogin = redirectedToLogin;
  }
}

export interface FetchJsonMeta {
  headers: Headers;
  status: number;
}

const SESSION_KEY = 'precision.session';
const TOKEN_KEY = 'precision.token';

function getAccessToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function clearStoredSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage failures (private mode, blocked, etc.)
  }
}

function shouldAutoRedirectOn401(url: string): boolean {
  // Don't redirect for explicit auth endpoints (e.g. bad credentials).
  return !/\/auth\/(login|register|reset-password|forgot-password|forgot-password\/confirm)(\?.*)?$/.test(url);
}

async function fetchJsonInternal<TResponse>(
  url: string,
  init?: RequestInit & { json?: unknown }
): Promise<{ data: TResponse; meta: FetchJsonMeta }> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');

  const hasJsonBody = Object.prototype.hasOwnProperty.call(init ?? {}, 'json');
  let body = init?.body;
  if (hasJsonBody) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify((init as any).json);
  }

  if (!headers.has('Authorization')) {
    const token = getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...init, headers, body });

  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '');

  if (!res.ok) {
    const redirectedToLogin = res.status === 401 && shouldAutoRedirectOn401(url);
    if (redirectedToLogin) {
      // Token likely expired/invalid. Clear local session + token then send user to login.
      clearStoredSession();
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        window.location.replace('/');
      }
    }
    throw new HttpError(`Request failed (${res.status})`, res.status, data, redirectedToLogin);
  }

  return { data: data as TResponse, meta: { headers: res.headers, status: res.status } };
}

export async function fetchJson<TResponse>(
  url: string,
  init?: RequestInit & { json?: unknown }
): Promise<TResponse> {
  const res = await fetchJsonInternal<TResponse>(url, init);
  return res.data;
}

export async function fetchJsonWithMeta<TResponse>(
  url: string,
  init?: RequestInit & { json?: unknown }
): Promise<{ data: TResponse; meta: FetchJsonMeta }> {
  return fetchJsonInternal<TResponse>(url, init);
}

