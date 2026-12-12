import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Camera, CheckCircle2, ClipboardList, KeyRound } from 'lucide-react';
import { attendanceApi } from '../api/attendance';
import { ApiRequestError } from '../api/client';
import { coursesApi } from '../api/courses';
import { sessionsApi } from '../api/sessions';
import { EmptyState } from '../components/EmptyState';
import { Layout } from '../components/Layout';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { QrScannerModal } from '../components/QrScannerModal';
import { AttendanceStatusBadge, SessionStatusBadge } from '../components/StatusBadge';
import { ToastBanner, type ToastMessage } from '../components/ToastBanner';
import type {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  Course,
} from '../types/api';

export const StudentDashboard: React.FC = () => {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [courses, setCourses] = useState<Course[]>([]);
  const [openSessions, setOpenSessions] = useState<AttendanceSession[]>([]);
  const [loadingOverview, setLoadingOverview] = useState(true);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [submittingCheckIn, setSubmittingCheckIn] = useState(false);
  const [lastCheckIn, setLastCheckIn] = useState<AttendanceRecord | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  // History state
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyTotalPages, setHistoryTotalPages] = useState(0);
  const [filterCourseId, setFilterCourseId] = useState('');
  const [filterStatus, setFilterStatus] = useState<AttendanceStatus | ''>('');
  const [loadingHistory, setLoadingHistory] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const [coursesRes, openRes] = await Promise.all([
        coursesApi.list({ size: 50 }),
        sessionsApi.listOpen(),
      ]);
      setCourses(coursesRes.content);
      setOpenSessions(openRes);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to load your courses.',
      });
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await attendanceApi.query({
        courseId: filterCourseId || undefined,
        status: filterStatus,
        page: historyPage,
        size: 15,
      });
      setHistory(res.content);
      setHistoryTotalPages(res.totalPages);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to load attendance history.',
      });
    } finally {
      setLoadingHistory(false);
    }
  }, [filterCourseId, filterStatus, historyPage]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const submitCheckIn = useCallback(
    async (token: string, method: 'QR' | 'MANUAL_CODE') => {
      const trimmed = token.trim();
      if (!trimmed) {
        setManualError('Please enter an attendance code.');
        return;
      }

      setSubmittingCheckIn(true);
      setManualError(null);
      try {
        const record = await attendanceApi.checkIn({ token: trimmed, method });
        setLastCheckIn(record);
        setManualCode('');
        setToast({
          type: 'success',
          text: `Checked in to ${record.courseCode} as ${record.status}.`,
        });
        await Promise.all([loadOverview(), loadHistory()]);
      } catch (err) {
        const msg =
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to check in. Please try again.';
        setManualError(msg);
        setToast({ type: 'error', text: msg });
      } finally {
        setSubmittingCheckIn(false);
      }
    },
    [loadHistory, loadOverview]
  );

  const handleQrDetected = useCallback(
    (decodedToken: string) => {
      setScannerOpen(false);
      void submitCheckIn(decodedToken, 'QR');
    },
    [submitCheckIn]
  );

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCheckIn(manualCode, 'MANUAL_CODE');
  };

  return (
    <Layout title="Student Portal" subtitle="Check in to live sessions and review your attendance">
      <ToastBanner message={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Check-In Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Session Check-In</h2>
            <p className="mt-1 text-xs text-slate-600">
              Scan the live QR code projected in class, or enter the manual fallback code.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Scan QR Code</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 text-xs uppercase tracking-wide text-slate-400">or manual code</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleManualSubmit} noValidate className="space-y-3">
            <div>
              <label htmlFor="manual-checkin-code" className="block text-xs font-medium text-slate-700">
                Attendance Code
              </label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  ref={manualInputRef}
                  id="manual-checkin-code"
                  name="token"
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Paste or type session code…"
                  aria-invalid={Boolean(manualError)}
                  className="block w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 font-mono text-xs shadow-sm"
                />
              </div>
              {manualError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700">
                  {manualError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submittingCheckIn}
              className="w-full rounded-lg border border-slate-300 bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submittingCheckIn ? 'Checking In…' : 'Submit Code'}
            </button>
          </form>

          {lastCheckIn && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950"
            >
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>Check-in confirmed</span>
              </div>
              <p className="mt-1">
                {lastCheckIn.courseCode} · Status: <strong>{lastCheckIn.status}</strong>
              </p>
            </div>
          )}
        </section>

        {/* Courses & Open Sessions */}
        <section className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Enrolled Courses & Live Sessions</h2>
            {loadingOverview ? (
              <LoadingSkeleton rows={3} label="Loading enrolled courses" />
            ) : courses.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="Not enrolled in any active courses"
                description="Once an administrator enrolls you in a course, it will appear here along with live attendance sessions."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {courses.map((course) => {
                  const open = openSessions.find((s) => s.courseId === course.id);
                  return (
                    <div
                      key={course.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">{course.code}</span>
                          {open && <SessionStatusBadge status="OPEN" />}
                        </div>
                        <p className="text-sm text-slate-800">{course.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {course.term} · {course.instructorName}
                        </p>
                      </div>
                      {open && (
                        <p className="text-xs font-medium text-emerald-800">
                          Session open now — scan QR or enter code to check in.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Attendance History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">My Attendance History</h2>
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Filter by course"
                  value={filterCourseId}
                  onChange={(e) => {
                    setFilterCourseId(e.target.value);
                    setHistoryPage(0);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">All courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value as AttendanceStatus | '');
                    setHistoryPage(0);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">All statuses</option>
                  <option value="PRESENT">PRESENT</option>
                  <option value="LATE">LATE</option>
                  <option value="ABSENT">ABSENT</option>
                </select>
              </div>
            </div>

            {loadingHistory ? (
              <LoadingSkeleton rows={4} label="Loading attendance history" />
            ) : history.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" />}
                title="No attendance records yet"
                description="Your check-ins and instructor-recorded statuses will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Course</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Checked In (UTC)</th>
                      <th className="px-4 py-3">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{r.courseCode}</div>
                          <div className="text-xs text-slate-500">{r.courseTitle}</div>
                        </td>
                        <td className="px-4 py-3">
                          <AttendanceStatusBadge status={r.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{r.checkInMethod}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {new Date(r.checkedInAt).toISOString().replace('T', ' ').slice(0, 19)}Z
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{r.note ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {historyTotalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600">
                    <span>Page {historyPage + 1} of {historyTotalPages}</span>
                    <div className="space-x-2">
                      <button
                        type="button"
                        disabled={historyPage === 0}
                        onClick={() => setHistoryPage((p) => p - 1)}
                        className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={historyPage + 1 >= historyTotalPages}
                        onClick={() => setHistoryPage((p) => p + 1)}
                        className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
        onSwitchToManual={() => manualInputRef.current?.focus()}
      />
    </Layout>
  );
};
