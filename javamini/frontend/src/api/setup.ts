import { apiRequest } from './client';
import type { AuthResponse, SetupStatusResponse } from '../types/api';

export interface InitialAdminPayload {
  fullName: string;
  email: string;
  studentOrStaffId?: string;
  password: string;
}

export const setupApi = {
  status: () => apiRequest<SetupStatusResponse>('/api/v1/setup/status', { skipAuth: true }),
  createInitialAdmin: (payload: InitialAdminPayload) =>
    apiRequest<AuthResponse>('/api/v1/setup/admin', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),
};
