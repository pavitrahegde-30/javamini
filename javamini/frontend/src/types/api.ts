export type UserRole = 'ADMIN' | 'INSTRUCTOR' | 'STUDENT';
export type SessionStatus = 'OPEN' | 'CLOSED';
export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT';
export type CheckInMethod = 'QR' | 'MANUAL_CODE' | 'INSTRUCTOR_MANUAL';

export interface ApiErrorPayload {
  timestamp: string;
  status: number;
  error: string;
  code: string;
  message: string;
  path: string;
  fieldErrors?: Record<string, string>;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  studentOrStaffId: string | null;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  accessToken: string;
  expiresInSeconds: number;
  user: User;
}

export interface SetupStatusResponse {
  initialized: boolean;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  term: string;
  instructorId: string;
  instructorName: string;
  instructorEmail: string;
  active: boolean;
  enrolledCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Enrollment {
  id: string;
  courseId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentOrStaffId: string | null;
  active: boolean;
  enrolledAt: string;
  updatedAt: string;
}

export interface AttendanceSession {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  createdById: string;
  createdByName: string;
  status: SessionStatus;
  startedAt: string;
  endedAt: string | null;
  lateAfterMinutes: number;
  qrRotationSeconds: number;
  checkedInCount: number;
  enrolledCount: number;
}

export interface SessionQr {
  sessionId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  qrToken: string;
  issuedAt: string;
  expiresAt: string;
  secondsRemaining: number;
  rotationSeconds: number;
  graceWindowSeconds: number;
  checkedInCount: number;
  enrolledCount: number;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  sessionStartedAt: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentOrStaffId: string | null;
  status: AttendanceStatus;
  checkInMethod: CheckInMethod;
  checkedInAt: string;
  recordedById: string;
  recordedByName: string;
  note: string | null;
}

export interface SessionRosterEntry {
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentOrStaffId: string | null;
  recordId: string | null;
  status: AttendanceStatus | null;
  checkInMethod: CheckInMethod | null;
  checkedInAt: string | null;
  note: string | null;
}

export interface AuditEvent {
  id: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
