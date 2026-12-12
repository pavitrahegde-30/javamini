import React from 'react';
import type { AttendanceStatus, SessionStatus } from '../types/api';

export const AttendanceStatusBadge: React.FC<{ status: AttendanceStatus | null }> = ({ status }) => {
  if (!status) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
        NOT MARKED
      </span>
    );
  }
  const styles: Record<AttendanceStatus, string> = {
    PRESENT: 'border-emerald-300 bg-emerald-100 text-emerald-900',
    LATE: 'border-amber-300 bg-amber-100 text-amber-900',
    ABSENT: 'border-rose-300 bg-rose-100 text-rose-900',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
};

export const SessionStatusBadge: React.FC<{ status: SessionStatus }> = ({ status }) => {
  const cls =
    status === 'OPEN'
      ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
      : 'border-slate-300 bg-slate-100 text-slate-700';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {status}
    </span>
  );
};

export const ActiveBadge: React.FC<{ active: boolean }> = ({ active }) => {
  const cls = active
    ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
    : 'border-slate-300 bg-slate-100 text-slate-700';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  );
};
