import { apiRequest } from './client';
import type { PageResponse, User, UserRole } from '../types/api';

export interface CreateUserPayload {
  fullName: string;
  email: string;
  studentOrStaffId?: string;
  role: UserRole;
  password: string;
}

export interface UpdateUserPayload {
  fullName: string;
  email: string;
  studentOrStaffId?: string;
  role: UserRole;
  active: boolean;
  newPassword?: string;
}

export const usersApi = {
  list: (params: { search?: string; role?: UserRole | ''; active?: string; page?: number; size?: number }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.role) qs.set('role', params.role);
    if (params.active === 'true' || params.active === 'false') qs.set('active', params.active);
    qs.set('page', String(params.page ?? 0));
    qs.set('size', String(params.size ?? 20));
    return apiRequest<PageResponse<User>>(`/api/v1/users?${qs.toString()}`);
  },
  listActiveByRole: (role: UserRole) =>
    apiRequest<User[]>(`/api/v1/users/active?role=${encodeURIComponent(role)}`),
  create: (payload: CreateUserPayload) =>
    apiRequest<User>('/api/v1/users', { method: 'POST', body: payload }),
  update: (id: string, payload: UpdateUserPayload) =>
    apiRequest<User>(`/api/v1/users/${id}`, { method: 'PUT', body: payload }),
};
