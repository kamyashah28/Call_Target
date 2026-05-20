import type { SessionUser, UserRecord, UserRole } from './types';
import {
  confirmForgotPasswordUser,
  loginUser,
  registerUser,
  requestForgotPasswordEmailUser,
  resetPasswordUser,
} from './api/auth';
import { getMe } from './api/users';
import { getApiErrorInfo } from './api/error';
import { getValidationErrors } from './api/validation';
import { randomId } from './lib/ids';

const USERS_KEY = 'precision.users';
const SESSION_KEY = 'precision.session';
const TOKEN_KEY = 'precision.token';

const MAX_STORED_PROFILE_PHOTO_CHARS = 1500;

function toStoredSessionUser(user: SessionUser): SessionUser {
  const photo = user.profile_photo ?? null;
  const shouldOmitPhoto =
    typeof photo === 'string' &&
    (photo.startsWith('data:') || photo.length > MAX_STORED_PROFILE_PHOTO_CHARS);

  if (!shouldOmitPhoto) return user;
  // Avoid localStorage quota issues by not persisting huge base64 payloads.
  const { profile_photo: _omit, ...rest } = user;
  return rest;
}

const toSessionUser = (user: UserRecord): SessionUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  profile_photo: user.profile_photo ?? null,
});

export function getUsers(): UserRecord[] {
  const raw = localStorage.getItem(USERS_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as UserRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUsers(users: UserRecord[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getSessionUser(): SessionUser | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function setSessionUser(user: SessionUser) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(toStoredSessionUser(user)));
}

function saveSession(user: SessionUser | null) {
  if (!user) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(toStoredSessionUser(user)));
}

function saveToken(token: string | null) {
  if (!token) {
    localStorage.removeItem(TOKEN_KEY);
    return;
  }
  localStorage.setItem(TOKEN_KEY, token);
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length < 2) return null;
  const payload = parts[1];
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(padded);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function getStringField(obj: Record<string, unknown> | null | undefined, key: string): string {
  if (!obj) return '';
  const v = obj[key];
  return typeof v === 'string' ? v : '';
}

function getStringOrNumberField(obj: Record<string, unknown> | null | undefined, key: string): string | number | null {
  if (!obj) return null;
  const v = obj[key];
  if (typeof v === 'string' || typeof v === 'number') return v;
  return null;
}

function getTokenFromLoginResponse(res: unknown): string | null {
  if (!isRecord(res)) return null;
  const candidates = ['access_token', 'token', 'accessToken', 'jwt'] as const;
  for (const key of candidates) {
    const v = res[key];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return null;
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  const payload = decodeJwtPayload(token);
  if (!payload) return false; // if it's not a JWT, let the server decide
  const exp = payload.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return exp <= nowSeconds;
}

export async function login(email: string, password: string): Promise<SessionUser> {
  try {
    const normalizedEmail = email.toLowerCase().trim();
    const res = await loginUser({ email: normalizedEmail, password });
    const token = getTokenFromLoginResponse(res);
    if (typeof token !== 'string' || !token.trim()) {
      throw new Error('Login response did not include an access token.');
    }
    saveToken(token);

    // Fast path: if token is a JWT and contains identity info, use it immediately
    // so the app can redirect without waiting for an extra `getMe()` request.
    const payload = decodeJwtPayload(token);
    const payloadEmail = (getStringField(payload, 'email') || getStringField(payload, 'user_email')).toLowerCase().trim();
    const payloadId =
      getStringOrNumberField(payload, 'id') ??
      getStringOrNumberField(payload, 'user_id') ??
      getStringOrNumberField(payload, 'sub') ??
      null;
    const payloadName = (getStringField(payload, 'name') || getStringField(payload, 'user_name')).trim();
    const payloadRole = (getStringField(payload, 'role') || getStringField(payload, 'user_role')).trim().toLowerCase();

    if (payload && payloadId != null) {
      if (payloadEmail && payloadEmail !== normalizedEmail) {
        saveToken(null);
        saveSession(null);
        throw new Error(
          'Sign-in identity mismatch. Another account is mapped to this credential. Please use a unique username or contact admin.',
        );
      }
      const role: UserRole = payloadRole === 'admin' || payloadRole === 'user' ? (payloadRole as UserRole) : 'user';
      const sessionUser: SessionUser = {
        id: String(payloadId),
        name: payloadName || normalizedEmail.split('@')[0] || 'User',
        email: payloadEmail || normalizedEmail,
        role,
        profile_photo: null,
      };
      saveSession(sessionUser);
      return sessionUser;
    }

    // Fallback: fetch identity from API (non-JWT token or missing claims).
    const me = await getMe();
    const meEmail = String(me.email ?? '').toLowerCase().trim();
    if (!meEmail || meEmail !== normalizedEmail) {
      saveToken(null);
      saveSession(null);
      throw new Error(
        'Sign-in identity mismatch. Another account is mapped to this credential. Please use a unique username or contact admin.',
      );
    }
    const sessionUser: SessionUser = {
      id: String(me.id),
      name: me.name,
      email: me.email,
      role: (me.role === 'admin' || me.role === 'user' ? me.role : 'user') as UserRole,
      profile_photo: me.profile_photo ?? null,
    };
    saveSession(sessionUser);
    return sessionUser;
  } catch (err) {
    const v = getValidationErrors(err);
    if (v) {
      const fieldMsgs = Object.entries(v.fieldErrors)
        .flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
      const msg = [...fieldMsgs, ...v.formErrors].join('\n') || 'Validation error';
      throw new Error(msg);
    }
    throw err;
  }
}

export async function register(name: string, email: string, password: string): Promise<void> {
  try {
    const normalizedEmail = email.toLowerCase().trim();
    await registerUser({
      name: name.trim(),
      email: normalizedEmail,
      password,
    });
    // Registration should not auto-login.
    saveSession(null);
    saveToken(null);
    return;
  } catch (err) {
    const v = getValidationErrors(err);
    if (v) {
      const fieldMsgs = Object.entries(v.fieldErrors)
        .flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
      const msg = [...fieldMsgs, ...v.formErrors].join('\n') || 'Validation error';
      throw new Error(msg);
    }
    throw err;
  }
}

export async function resetPassword(email: string, oldPassword: string, newPassword: string): Promise<string> {
  try {
    const normalizedEmail = email.toLowerCase().trim();
    const res = await resetPasswordUser({ email: normalizedEmail, old_password: oldPassword, new_password: newPassword });
    if (isRecord(res)) {
      const message = typeof res.message === 'string' ? res.message.trim() : '';
      if (message) return message;
      const detail = typeof res.detail === 'string' ? res.detail.trim() : '';
      if (detail) return detail;
    }
    return '';
  } catch (err) {
    const v = getValidationErrors(err);
    if (v) {
      const fieldMsgs = Object.entries(v.fieldErrors).flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
      const msg = [...fieldMsgs, ...v.formErrors].join('\n') || 'Validation error';
      throw new Error(msg);
    }
    const info = getApiErrorInfo(err, 'Failed to reset password.');
    throw new Error(info.message || 'Failed to reset password.');
  }
}

export async function requestForgotPasswordEmail(email: string): Promise<void> {
  try {
    const normalizedEmail = email.toLowerCase().trim();
    await requestForgotPasswordEmailUser({ email: normalizedEmail });
  } catch (err) {
    const v = getValidationErrors(err);
    if (v) {
      const fieldMsgs = Object.entries(v.fieldErrors).flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
      const msg = [...fieldMsgs, ...v.formErrors].join('\n') || 'Validation error';
      throw new Error(msg);
    }
    throw err;
  }
}

export async function confirmForgotPassword(input: {
  token: string;
  password: string;
  confirmNewPassword: string;
}): Promise<void> {
  try {
    await confirmForgotPasswordUser({
      token: input.token.trim(),
      new_password: input.password,
      confirm_password: input.confirmNewPassword,
    });
  } catch (err) {
    const v = getValidationErrors(err);
    if (v) {
      const fieldMsgs = Object.entries(v.fieldErrors).flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
      const msg = [...fieldMsgs, ...v.formErrors].join('\n') || 'Validation error';
      throw new Error(msg);
    }
    throw err;
  }
}

export function logout() {
  saveSession(null);
  saveToken(null);
}

export function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): UserRecord {
  const users = getUsers();
  const normalizedEmail = input.email.toLowerCase().trim();
  if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new Error('Email already exists');
  }
  const user: UserRecord = {
    id: randomId(),
    name: input.name.trim(),
    email: normalizedEmail,
    password: input.password,
    role: input.role,
    createdAt: new Date().toISOString(),
    email_to: '',
    email_cc: '',
    extension: null
  };
  const next = [...users, user];
  saveUsers(next);
  return user;
}

export function updateUser(
  id: string,
  input: { name: string; email: string; password?: string; role: UserRole },
): UserRecord {
  const users = getUsers();
  const normalizedEmail = input.email.toLowerCase().trim();
  const duplicate = users.find((u) => u.id !== id && u.email.toLowerCase() === normalizedEmail);
  if (duplicate) {
    throw new Error('Email already exists');
  }
  let updatedUser: UserRecord | null = null;
  const next = users.map((u) => {
    if (u.id !== id) return u;
    updatedUser = {
      ...u,
      name: input.name.trim(),
      email: normalizedEmail,
      role: input.role,
      password: input.password?.trim() ? input.password : u.password,
    };
    return updatedUser;
  });
  if (!updatedUser) {
    throw new Error('User not found');
  }
  saveUsers(next);
  const session = getSessionUser();
  if (session?.id === id) {
    saveSession(toSessionUser(updatedUser));
  }
  return updatedUser;
}

export function deleteUser(id: string) {
  const users = getUsers();
  const target = users.find((u) => u.id === id);
  if (!target) {
    throw new Error('User not found');
  }
  if (target.role === 'admin') {
    const adminCount = users.filter((u) => u.role === 'admin').length;
    if (adminCount <= 1) {
      throw new Error('At least one admin is required');
    }
  }
  const next = users.filter((u) => u.id !== id);
  saveUsers(next);
  const session = getSessionUser();
  if (session?.id === id) {
    saveSession(null);
  }
}
