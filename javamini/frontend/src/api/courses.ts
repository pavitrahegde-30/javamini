import { apiRequest } from './client';
import type { Course, Enrollment, PageResponse } from '../types/api';

export interface CreateCoursePayload {
  code: string;
  title: string;
  term: string;
  instructorId: string;
}

export interface UpdateCoursePayload extends CreateCoursePayload {
  active: boolean;
}

export const coursesApi = {
  list: (params: { search?: string; active?: string; page?: number; size?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.active === 'true' || params.active === 'false') qs.set('active', params.active);
    qs.set('page', String(params.page ?? 0));
    qs.set('size', String(params.size ?? 20));
    return apiRequest<PageResponse<Course>>(`/api/v1/courses?${qs.toString()}`);
  },
  create: (payload: CreateCoursePayload) =>
    apiRequest<Course>('/api/v1/courses', { method: 'POST', body: payload }),
  update: (id: string, payload: UpdateCoursePayload) =>
    apiRequest<Course>(`/api/v1/courses/${id}`, { method: 'PUT', body: payload }),
  listEnrollments: (courseId: string) =>
    apiRequest<Enrollment[]>(`/api/v1/courses/${courseId}/enrollments`),
  enrollStudent: (courseId: string, studentId: string) =>
    apiRequest<Enrollment>(`/api/v1/courses/${courseId}/enrollments`, {
      method: 'POST',
      body: { studentId },
    }),
  updateEnrollmentStatus: (enrollmentId: string, active: boolean) =>
    apiRequest<Enrollment>(`/api/v1/enrollments/${enrollmentId}`, {
      method: 'PATCH',
      body: { active },
    }),
};
