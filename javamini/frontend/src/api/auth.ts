import { apiRequest } from './client';
import type { AuthResponse, User } from '../types/api';

export interface LoginPayload {
  email: string;
  password: string;
}

export const authApi = {
  login: (payload: LoginPayload) =>
    apiRequest<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),
  refresh: () =>
    apiRequest<AuthResponse>('/api/v1/auth/refresh', {
      method: 'POST',
      skipAuth: true,
    }),
  logout: () =>
    apiRequest<void>('/api/v1/auth/logout', {
      method: 'POST',
      skipAuth: true,
    }),
  me: () => apiRequest<User>('/api/v1/auth/me'),
};
