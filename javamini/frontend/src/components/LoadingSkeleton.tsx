import React from 'react';

export const LoadingSkeleton: React.FC<{ rows?: number; label?: string }> = ({
  rows = 4,
  label = 'Loading data…',
}) => (
  <div role="status" aria-live="polite" className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
    <span className="sr-only">{label}</span>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="h-10 animate-pulse rounded-lg bg-slate-100" />
    ))}
  </div>
);
