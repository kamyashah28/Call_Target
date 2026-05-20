import type { UserRole } from '../types';
import { API_BASE_URL } from './config';
import { fetchJson } from './http';

export interface ApiUser {
  id: number;
  name: string;
  email: string;
  role: UserRole | string;
  extension?: string | null;
  created_at: string | null;
  updated_at: string | null;
  profile_photo?: string | null;
  email_to?: string | null;
  email_cc?: string | null;
}

export type MeResponse = ApiUser;

export interface CreateUserRequest {
  name: string;
  email: string;
  password: string;
  role: UserRole | string | null;
  email_to: string;
  email_cc: string;
}

export interface UpdateUserRequest {
  name?: string | null;
  email?: string | null;
  password?: string | null;
  role?: UserRole | string | null;
  profile_photo?: string | null;
  email_to?: string | null;
  email_cc?: string | null;
}

export function getMe(): Promise<MeResponse> {
  return fetchJson<MeResponse>(`${API_BASE_URL}/users/me`);
}

export function listUsers(): Promise<ApiUser[]> {
  return fetchJson<ApiUser[]>(`${API_BASE_URL}/users`);
}

export function getUser(userId: number): Promise<ApiUser> {
  return fetchJson<ApiUser>(`${API_BASE_URL}/users/${userId}`);
}

export function createUser(input: CreateUserRequest): Promise<ApiUser> {
  return fetchJson<ApiUser>(`${API_BASE_URL}/users`, {
    method: 'POST',
    json: input,
  });
}

export function updateUser(userId: number, input: UpdateUserRequest): Promise<ApiUser> {
  return fetchJson<ApiUser>(`${API_BASE_URL}/users/${userId}`, {
    method: 'PUT',
    json: input,
  });
}

export function deleteUser(userId: number): Promise<void> {
  return fetchJson<void>(`${API_BASE_URL}/users/${userId}`, {
    method: 'DELETE',
  });
}

