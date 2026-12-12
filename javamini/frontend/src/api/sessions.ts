import { apiRequest } from './client';
import type { AttendanceSession, PageResponse, SessionQr } from '../types/api';

export interface StartSessionPayload {
  lateAfterMinutes?: number;
  qrRotationSeconds?: number;
}

export const sessionsApi = {
  listOpen: () => apiRequest<AttendanceSession[]>('/api/v1/sessions/open'),
  listByCourse: (courseId: string, page = 0, size = 10) =>
    apiRequest<PageResponse<AttendanceSession>>(
      `/api/v1/courses/${courseId}/sessions?page=${page}&size=${size}`
    ),
  start: (courseId: string, payload?: StartSessionPayload) =>
    apiRequest<AttendanceSession>(`/api/v1/courses/${courseId}/sessions`, {
      method: 'POST',
      body: payload ?? {},
    }),
  getQr: (sessionId: string) => apiRequest<SessionQr>(`/api/v1/sessions/${sessionId}/qr`),
  close: (sessionId: string, markRemainingAbsent = true) =>
    apiRequest<AttendanceSession>(`/api/v1/sessions/${sessionId}/close`, {
      method: 'POST',
      body: { markRemainingAbsent },
    }),
};
