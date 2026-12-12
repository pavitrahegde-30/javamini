import { apiRequest } from './client';
import type { AuditEvent, PageResponse } from '../types/api';

export const auditApi = {
  list: (params: { action?: string; entityType?: string; page?: number; size?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.action) qs.set('action', params.action);
    if (params.entityType) qs.set('entityType', params.entityType);
    qs.set('page', String(params.page ?? 0));
    qs.set('size', String(params.size ?? 25));
    return apiRequest<PageResponse<AuditEvent>>(`/api/v1/audit-events?${qs.toString()}`);
  },
};
