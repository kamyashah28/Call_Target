import type { UserRole } from '../types';
import { API_BASE_URL } from './config';
import { fetchJson } from './http';

export interface LoginUserRequest {
  email: string;
  password: string;
}

export interface LoginUserResponse {
  access_token: string;
  token_type: 'bearer' | string;
}

export interface ResetPasswordRequest {
  email: string;
  old_password: string;
  new_password: string;
}

export interface ForgotPasswordEmailRequest {
  email: string;
}

export interface ForgotPasswordConfirmRequest {
  token: string;
  new_password: string;
  confirm_password: string;
}

export interface RegisterUserRequest {
  name: string;
  email: string;
  password: string;
}

export interface RegisterUserResponse {
  id: number;
  name: string;
  email: string;
  role: UserRole | string;
  created_at: string;
  updated_at: string;
}

export function registerUser(input: RegisterUserRequest): Promise<RegisterUserResponse> {
  return fetchJson<RegisterUserResponse>(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    json: input,
  });
}

export function loginUser(input: LoginUserRequest): Promise<LoginUserResponse> {
  return fetchJson<LoginUserResponse>(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    json: input,
  });
}

export function resetPasswordUser(input: ResetPasswordRequest): Promise<unknown> {
  return fetchJson<unknown>(`${API_BASE_URL}/auth/reset-password`, {
    method: 'POST',
    json: input,
  });
}

export function requestForgotPasswordEmailUser(input: ForgotPasswordEmailRequest): Promise<unknown> {
  return fetchJson<unknown>(`${API_BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    json: input,
  });
}

export function confirmForgotPasswordUser(input: ForgotPasswordConfirmRequest): Promise<unknown> {
  return fetchJson<unknown>(`${API_BASE_URL}/auth/forgot-password/confirm`, {
    method: 'POST',
    json: input,
  });
}

