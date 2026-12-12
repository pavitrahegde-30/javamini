import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Play,
  QrCode,
  Square,
  Users,
} from 'lucide-react';
import { attendanceApi } from '../api/attendance';
import { ApiRequestError } from '../api/client';
import { coursesApi } from '../api/courses';
import { sessionsApi } from '../api/sessions';
import { EmptyState } from '../components/EmptyState';
import { Layout } from '../components/Layout';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { QrCodeCanvas } from '../components/QrCodeCanvas';
import { AttendanceStatusBadge, SessionStatusBadge } from '../components/StatusBadge';
import { ToastBanner, type ToastMessage } from '../components/ToastBanner';
import type {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  Course,
  SessionQr,
  SessionRosterEntry,
} from '../types/api';

export const InstructorDashboard: React.FC = () => {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [loadingCourses, setLoadingCourses] = useState(true);

  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Start session form (initializes empty)
  const [lateAfterInput, setLateAfterInput] = useState('');
  const [rotationInput, setRotationInput] = useState('');
  const [startingSession, setStartingSession] = useState(false);
  const [markAbsentOnClose, setMarkAbsentOnClose] = useState(true);

  // Live QR state
  const [liveQr, setLiveQr] = useState<SessionQr | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);

  // Roster & manual override
  const [roster, setRoster] = useState<SessionRosterEntry[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [overrideDrafts, setOverrideDrafts] = useState<
    Record<string, { status: AttendanceStatus; note: string }>
  >({});

  // Course attendance history
  const [historyRecords, setHistoryRecords] = useState<AttendanceRecord[]>([]);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyTotalPages, setHistoryTotalPages] = useState(0);
  const [historyStatus, setHistoryStatus] = useState<AttendanceStatus | ''>('');
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const res = await coursesApi.list({ size: 50 });
      setCourses(res.content);
      if (res.content.length > 0 && !selectedCourseId) {
        setSelectedCourseId(res.content[0].id);
      }
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load courses.',
      });
    } finally {
      setLoadingCourses(false);
    }
  }, [selectedCourseId]);

  const loadCourseSessions = useCallback(async () => {
    if (!selectedCourseId) {
      setSessions([]);
      return;
    }
    setLoadingSessions(true);
    try {
      const res = await sessionsApi.listByCourse(selectedCourseId, 0, 20);
      setSessions(res.content);
      const openSession = res.content.find((s) => s.status === 'OPEN');
      if (openSession) {
        setSelectedSessionId(openSession.id);
      } else if (res.content.length > 0) {
        setSelectedSessionId((prev) =>
          res.content.some((s) => s.id === prev) ? prev : res.content[0].id
        );
      } else {
        setSelectedSessionId('');
      }
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load sessions.',
      });
    } finally {
      setLoadingSessions(false);
    }
  }, [selectedCourseId]);

  const loadRoster = useCallback(async () => {
    if (!selectedSessionId) {
      setRoster([]);
      return;
    }
    setLoadingRoster(true);
    try {
      const data = await attendanceApi.getSessionRoster(selectedSessionId);
      setRoster(data);
      setOverrideDrafts((prev) => {
        const next = { ...prev };
        for (const entry of data) {
          if (!next[entry.studentId]) {
            next[entry.studentId] = {
              status: entry.status ?? 'PRESENT',
              note: entry.note ?? '',
            };
          }
        }
        return next;
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load session roster.',
      });
    } finally {
      setLoadingRoster(false);
    }
  }, [selectedSessionId]);

  const loadHistory = useCallback(async () => {
    if (!selectedCourseId) {
      setHistoryRecords([]);
      return;
    }
    try {
      const res = await attendanceApi.query({
        courseId: selectedCourseId,
        status: historyStatus,
        from: historyFrom ? new Date(`${historyFrom}T00:00:00.000Z`).toISOString() : undefined,
        to: historyTo ? new Date(`${historyTo}T23:59:59.999Z`).toISOString() : undefined,
        search: historySearch || undefined,
        page: historyPage,
        size: 15,
      });
      setHistoryRecords(res.content);
      setHistoryTotalPages(res.totalPages);
    } catch {
      // Ignore transient query errors
    }
  }, [selectedCourseId, historyStatus, historyFrom, historyTo, historySearch, historyPage]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    void loadCourseSessions();
  }, [loadCourseSessions]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const selectedSession = sessions.find((s) => s.id === selectedSessionId) ?? null;
  const openSession = sessions.find((s) => s.status === 'OPEN') ?? null;

  const refreshQr = useCallback(async (sessionId: string) => {
    try {
      const qr = await sessionsApi.getQr(sessionId);
      setLiveQr(qr);
      setCountdown(qr.secondsRemaining);
    } catch {
      setLiveQr(null);
    }
  }, []);

  useEffect(() => {
    if (!openSession) {
      setLiveQr(null);
      return;
    }
    void refreshQr(openSession.id);
    const pollId = window.setInterval(() => {
      void refreshQr(openSession.id);
      if (selectedSessionId === openSession.id) {
        void loadRoster();
      }
    }, 2000);

    const tickId = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      window.clearInterval(pollId);
      window.clearInterval(tickId);
    };
  }, [openSession, selectedSessionId, refreshQr, loadRoster]);

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setStartingSession(true);
    try {
      const payload: { lateAfterMinutes?: number; qrRotationSeconds?: number } = {};
      if (lateAfterInput.trim()) payload.lateAfterMinutes = Number(lateAfterInput);
      if (rotationInput.trim()) payload.qrRotationSeconds = Number(rotationInput);

      const started = await sessionsApi.start(selectedCourseId, payload);
      setLateAfterInput('');
      setRotationInput('');
      setSelectedSessionId(started.id);
      setToast({ type: 'success', text: `Attendance session started for ${started.courseCode}.` });
      await loadCourseSessions();
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to start session.',
      });
    } finally {
      setStartingSession(false);
    }
  };

  const handleCloseSession = async (sessionId: string) => {
    try {
      await sessionsApi.close(sessionId, markAbsentOnClose);
      setLiveQr(null);
      setToast({ type: 'success', text: 'Session closed and QR tokens invalidated.' });
      await Promise.all([loadCourseSessions(), loadRoster(), loadHistory()]);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to close session.',
      });
    }
  };

  const handleManualOverride = async (studentId: string) => {
    if (!selectedSessionId) return;
    const draft = overrideDrafts[studentId];
    if (!draft) return;

    try {
      await attendanceApi.manualOverride(selectedSessionId, {
        studentId,
        status: draft.status,
        note: draft.note.trim() || undefined,
      });
      setToast({ type: 'success', text: 'Attendance updated and logged to audit trail.' });
      await Promise.all([loadRoster(), loadHistory(), loadCourseSessions()]);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to update attendance.',
      });
    }
  };

  const handleCopyToken = async () => {
    if (!liveQr?.qrToken) return;
    try {
      await navigator.clipboard.writeText(liveQr.qrToken);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setToast({ type: 'error', text: 'Copy failed. Select and copy the code manually.' });
    }
  };

  const handleExportCsv = async () => {
    if (!selectedCourseId) return;
    try {
      const { blob, filename } = await attendanceApi.exportCourseCsv(selectedCourseId, {
        status: historyStatus,
        from: historyFrom ? new Date(`${historyFrom}T00:00:00.000Z`).toISOString() : undefined,
        to: historyTo ? new Date(`${historyTo}T23:59:59.999Z`).toISOString() : undefined,
        search: historySearch || undefined,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to export CSV.',
      });
    }
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) ?? null;

  return (
    <Layout title="Instructor Workspace" subtitle="Launch rotating QR sessions, manage rosters, and export reports">
      <ToastBanner message={toast} onDismiss={() => setToast(null)} />

      {loadingCourses ? (
        <LoadingSkeleton rows={4} label="Loading assigned courses" />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No courses assigned yet"
          description="Ask an administrator to create a course and assign your instructor account before starting attendance sessions."
        />
      ) : (
        <div className="space-y-6">
          {/* Course selector & Start Session */}
          <section className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1 space-y-4">
              <div>
                <label htmlFor="inst-course-select" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Assigned Course
                </label>
                <select
                  id="inst-course-select"
                  value={selectedCourseId}
                  onChange={(e) => {
                    setSelectedCourseId(e.target.value);
                    setSelectedSessionId('');
                    setHistoryPage(0);
                  }}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title} ({c.term})
                    </option>
                  ))}
                </select>
                {selectedCourse && (
                  <p className="mt-2 text-xs text-slate-500">
                    Enrolled students: <strong>{selectedCourse.enrolledCount}</strong>
                  </p>
                )}
              </div>

              {!openSession ? (
                <form onSubmit={(e) => void handleStartSession(e)} className="border-t border-slate-200 pt-4 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900">Start New Attendance Session</h2>
                  <div>
                    <label htmlFor="late-after-input" className="block text-xs font-medium text-slate-700">
                      Late After (minutes) <span className="text-slate-400">(optional, default 10)</span>
                    </label>
                    <input
                      id="late-after-input"
                      type="number"
                      min={0}
                      max={1440}
                      value={lateAfterInput}
                      onChange={(e) => setLateAfterInput(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="rotation-seconds-input" className="block text-xs font-medium text-slate-700">
                      QR Rotation (seconds) <span className="text-slate-400">(optional, default 30)</span>
                    </label>
                    <input
                      id="rotation-seconds-input"
                      type="number"
                      min={5}
                      max={300}
                      value={rotationInput}
                      onChange={(e) => setRotationInput(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={startingSession}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>{startingSession ? 'Starting…' : 'Start Session'}</span>
                  </button>
                </form>
              ) : (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-emerald-800">Session Open</span>
                    <SessionStatusBadge status="OPEN" />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={markAbsentOnClose}
                      onChange={(e) => setMarkAbsentOnClose(e.target.checked)}
                    />
                    <span>Mark unchecked students ABSENT on close</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCloseSession(openSession.id)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                    <span>Close Session</span>
                  </button>
                </div>
              )}
            </div>

            {/* Live QR Projector */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
              {openSession && liveQr ? (
                <div className="flex flex-col items-center gap-6 md:flex-row md:items-start">
                  <div className="shrink-0">
                    <QrCodeCanvas
                      value={liveQr.qrToken}
                      size={230}
                      label={`Attendance QR code for ${liveQr.courseCode}`}
                    />
                  </div>
                  <div className="flex-1 space-y-4 w-full">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-brand-700">
                        Live Session Projector
                      </span>
                      <h2 className="text-xl font-bold text-slate-900">
                        {liveQr.courseCode} — {liveQr.courseTitle}
                      </h2>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Next Rotation</span>
                        </div>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900" aria-live="polite">
                          {countdown}s
                        </p>
                        <p className="text-[11px] text-slate-500">
                          +{liveQr.graceWindowSeconds}s grace window
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Checked In</span>
                        </div>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                          {liveQr.checkedInCount} / {liveQr.enrolledCount}
                        </p>
                        <p className="text-[11px] text-slate-500">enrolled students</p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-700">Manual Fallback Code</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyToken()}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {copiedCode ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Copy Code</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="mt-1.5 break-all font-mono text-xs font-semibold text-slate-900 select-all">
                        {liveQr.qrToken}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={<QrCode className="h-5 w-5" />}
                  title="No active session running"
                  description="Start a session on the left to project a live rotating QR code and fallback check-in code for your students."
                />
              )}
            </div>
          </section>

          {/* Session selector & Manual Override Roster */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Session Roster & Manual Override</h2>
                <p className="text-xs text-slate-500">
                  Every manual update writes an immutable audit event with timestamp and optional note.
                </p>
              </div>
              {sessions.length > 0 && (
                <div>
                  <label htmlFor="roster-session-select" className="sr-only">Select session</label>
                  <select
                    id="roster-session-select"
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {new Date(s.startedAt).toISOString().replace('T', ' ').slice(0, 16)}Z — {s.status} ({s.checkedInCount}/{s.enrolledCount})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {loadingSessions || loadingRoster ? (
              <LoadingSkeleton rows={4} label="Loading session roster" />
            ) : !selectedSession ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No sessions recorded yet"
                description="Once you start a session, enrolled students will appear here for live tracking and manual overrides."
              />
            ) : roster.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No students enrolled in this course"
                description="Ask an administrator to enroll active students in this course."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Current Status</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Override Status</th>
                      <th className="px-4 py-3">Reason / Note</th>
                      <th className="px-4 py-3 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {roster.map((entry) => {
                      const draft = overrideDrafts[entry.studentId] ?? {
                        status: entry.status ?? 'PRESENT',
                        note: entry.note ?? '',
                      };
                      return (
                        <tr key={entry.studentId}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{entry.studentName}</div>
                            <div className="text-xs text-slate-500">
                              {entry.studentEmail} {entry.studentOrStaffId ? `· ${entry.studentOrStaffId}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <AttendanceStatusBadge status={entry.status} />
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {entry.checkInMethod ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              aria-label={`Attendance status for ${entry.studentName}`}
                              value={draft.status}
                              onChange={(e) =>
                                setOverrideDrafts((prev) => ({
                                  ...prev,
                                  [entry.studentId]: {
                                    ...draft,
                                    status: e.target.value as AttendanceStatus,
                                  },
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                            >
                              <option value="PRESENT">PRESENT</option>
                              <option value="LATE">LATE</option>
                              <option value="ABSENT">ABSENT</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              aria-label={`Note for ${entry.studentName}`}
                              value={draft.note}
                              placeholder="Optional note…"
                              onChange={(e) =>
                                setOverrideDrafts((prev) => ({
                                  ...prev,
                                  [entry.studentId]: { ...draft, note: e.target.value },
                                }))
                              }
                              className="w-full min-w-[160px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleManualOverride(entry.studentId)}
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                              Save
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Course Attendance History & CSV Export */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Course Attendance History</h2>
                <p className="text-xs text-slate-500">Filter records across sessions and export sanitized CSV.</p>
              </div>
              <button
                type="button"
                onClick={() => void handleExportCsv()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="inst-hist-status" className="block text-xs font-medium text-slate-700">Status</label>
                <select
                  id="inst-hist-status"
                  value={historyStatus}
                  onChange={(e) => {
                    setHistoryStatus(e.target.value as AttendanceStatus | '');
                    setHistoryPage(0);
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All statuses</option>
                  <option value="PRESENT">PRESENT</option>
                  <option value="LATE">LATE</option>
                  <option value="ABSENT">ABSENT</option>
                </select>
              </div>
              <div>
                <label htmlFor="inst-hist-from" className="block text-xs font-medium text-slate-700">From</label>
                <input
                  id="inst-hist-from"
                  type="date"
                  value={historyFrom}
                  onChange={(e) => {
                    setHistoryFrom(e.target.value);
                    setHistoryPage(0);
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="inst-hist-to" className="block text-xs font-medium text-slate-700">To</label>
                <input
                  id="inst-hist-to"
                  type="date"
                  value={historyTo}
                  onChange={(e) => {
                    setHistoryTo(e.target.value);
                    setHistoryPage(0);
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="inst-hist-search" className="block text-xs font-medium text-slate-700">Student</label>
                <input
                  id="inst-hist-search"
                  type="search"
                  placeholder="Name, email, or ID…"
                  value={historySearch}
                  onChange={(e) => {
                    setHistorySearch(e.target.value);
                    setHistoryPage(0);
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {historyRecords.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No attendance records match your filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Checked In (UTC)</th>
                      <th className="px-4 py-3">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyRecords.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{r.studentName}</div>
                          <div className="text-xs text-slate-500">{r.studentEmail}</div>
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
          </section>
        </div>
      )}
    </Layout>
  );
};
