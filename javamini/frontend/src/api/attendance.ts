import { apiDownload, apiRequest } from './client';
import type {
  AttendanceRecord,
  AttendanceStatus,
  CheckInMethod,
  PageResponse,
  SessionRosterEntry,
} from '../types/api';

export interface CheckInPayload {
  token: string;
  method: Extract<CheckInMethod, 'QR' | 'MANUAL_CODE'>;
}

export interface ManualAttendancePayload {
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

export interface AttendanceQueryParams {
  courseId?: string;
  sessionId?: string;
  status?: AttendanceStatus | '';
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  size?: number;
}

function buildAttendanceQuery(params: AttendanceQueryParams): string {
  const qs = new URLSearchParams();
  if (params.courseId) qs.set('courseId', params.courseId);
  if (params.sessionId) qs.set('sessionId', params.sessionId);
  if (params.status) qs.set('status', params.status);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.search) qs.set('search', params.search);
  if (params.page !== undefined) qs.set('page', String(params.page));
  if (params.size !== undefined) qs.set('size', String(params.size));
  return qs.toString();
}

export const attendanceApi = {
  checkIn: (payload: CheckInPayload) =>
    apiRequest<AttendanceRecord>('/api/v1/attendance/check-in', {
      method: 'POST',
      body: payload,
    }),
  query: (params: AttendanceQueryParams = {}) => {
    const queryStr = buildAttendanceQuery({ page: 0, size: 20, ...params });
    return apiRequest<PageResponse<AttendanceRecord>>(`/api/v1/attendance?${queryStr}`);
  },
  getSessionRoster: (sessionId: string) =>
    apiRequest<SessionRosterEntry[]>(`/api/v1/sessions/${sessionId}/roster`),
  manualOverride: (sessionId: string, payload: ManualAttendancePayload) =>
    apiRequest<AttendanceRecord>(`/api/v1/sessions/${sessionId}/attendance`, {
      method: 'PUT',
      body: payload,
    }),
  exportCourseCsv: (courseId: string, params: Omit<AttendanceQueryParams, 'courseId' | 'page' | 'size'> = {}) => {
    const queryStr = buildAttendanceQuery(params);
    const suffix = queryStr ? `?${queryStr}` : '';
    return apiDownload(`/api/v1/courses/${courseId}/attendance/export${suffix}`);
  },
};
