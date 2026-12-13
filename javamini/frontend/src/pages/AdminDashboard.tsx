import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Download,
  History,
  Plus,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { attendanceApi } from '../api/attendance';
import { auditApi } from '../api/audit';
import { ApiRequestError } from '../api/client';
import { coursesApi } from '../api/courses';
import { usersApi } from '../api/users';
import { EmptyState } from '../components/EmptyState';
import { Layout } from '../components/Layout';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ActiveBadge, AttendanceStatusBadge } from '../components/StatusBadge';
import { ToastBanner, type ToastMessage } from '../components/ToastBanner';
import { useAuth } from '../context/AuthContext';
import { ShieldCheck, GraduationCap } from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  AuditEvent,
  Course,
  Enrollment,
  User,
  UserRole,
} from '../types/api';

type AdminTab = 'users' | 'courses' | 'enrollments' | 'attendance' | 'audit';
const RoleBadge: React.FC<{ role: string }> = ({ role }) => {
  const normalized = role?.toUpperCase();

  if (normalized === 'ADMIN') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 border border-blue-200">
        <ShieldCheck className="w-3.5 h-3.5" />
        ADMIN
      </span>
    );
  }

  if (normalized === 'INSTRUCTOR') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-700 border border-purple-200">
        <BookOpen className="w-3.5 h-3.5" />
        INSTRUCTOR
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-700 border border-teal-200">
      <GraduationCap className="w-3.5 h-3.5" />
      STUDENT
    </span>
  );
};
export const AdminDashboard: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Users state
  const [users, setUsers] = useState<User[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(0);
  const [usersTotalPages, setUsersTotalPages] = useState(0);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | ''>('');
  const [userActiveFilter, setUserActiveFilter] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(true);

  // Create user form (initializes completely empty)
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserStaffId, setNewUserStaffId] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole | ''>('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [userFormErrors, setUserFormErrors] = useState<Record<string, string>>({});
  const [savingUser, setSavingUser] = useState(false);

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserStaffId, setEditUserStaffId] = useState('');
  const [editUserRole, setEditUserRole] = useState<UserRole>('STUDENT');
  const [editUserActive, setEditUserActive] = useState(true);
  const [editUserPassword, setEditUserPassword] = useState('');
  const [editUserErrors, setEditUserErrors] = useState<Record<string, string>>({});

  // Courses state
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesTotal, setCoursesTotal] = useState(0);
  const [coursesPage, setCoursesPage] = useState(0);
  const [coursesTotalPages, setCoursesTotalPages] = useState(0);
  const [courseSearch, setCourseSearch] = useState('');
  const [courseActiveFilter, setCourseActiveFilter] = useState('');
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [activeInstructors, setActiveInstructors] = useState<User[]>([]);

  // Create course form (initializes completely empty)
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseTerm, setNewCourseTerm] = useState('');
  const [newCourseInstructorId, setNewCourseInstructorId] = useState('');
  const [courseFormErrors, setCourseFormErrors] = useState<Record<string, string>>({});
  const [savingCourse, setSavingCourse] = useState(false);

  // Edit course modal state
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [editCourseCode, setEditCourseCode] = useState('');
  const [editCourseTitle, setEditCourseTitle] = useState('');
  const [editCourseTerm, setEditCourseTerm] = useState('');
  const [editCourseInstructorId, setEditCourseInstructorId] = useState('');
  const [editCourseActive, setEditCourseActive] = useState(true);
  const [editCourseErrors, setEditCourseErrors] = useState<Record<string, string>>({});

  // Enrollments state
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [activeStudents, setActiveStudents] = useState<User[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);
  const [savingEnrollment, setSavingEnrollment] = useState(false);

  // Attendance state
  const [attRecords, setAttRecords] = useState<AttendanceRecord[]>([]);
  const [attPage, setAttPage] = useState(0);
  const [attTotalPages, setAttTotalPages] = useState(0);
  const [attCourseId, setAttCourseId] = useState('');
  const [attStatus, setAttStatus] = useState<AttendanceStatus | ''>('');
  const [attFrom, setAttFrom] = useState('');
  const [attTo, setAttTo] = useState('');
  const [attSearch, setAttSearch] = useState('');
  const [loadingAtt, setLoadingAtt] = useState(false);

  // Audit state
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditPage, setAuditPage] = useState(0);
  const [auditTotalPages, setAuditTotalPages] = useState(0);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [loadingAudit, setLoadingAudit] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await usersApi.list({
        search: userSearch,
        role: userRoleFilter,
        active: userActiveFilter,
        page: usersPage,
        size: 15,
      });
      setUsers(res.content);
      setUsersTotal(res.totalElements);
      setUsersTotalPages(res.totalPages);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load users.',
      });
    } finally {
      setLoadingUsers(false);
    }
  }, [userSearch, userRoleFilter, userActiveFilter, usersPage]);

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const [coursesRes, instructorsRes] = await Promise.all([
        coursesApi.list({ search: courseSearch, active: courseActiveFilter, page: coursesPage, size: 15 }),
        usersApi.listActiveByRole('INSTRUCTOR'),
      ]);
      setCourses(coursesRes.content);
      setCoursesTotal(coursesRes.totalElements);
      setCoursesTotalPages(coursesRes.totalPages);
      setActiveInstructors(instructorsRes);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load courses.',
      });
    } finally {
      setLoadingCourses(false);
    }
  }, [courseSearch, courseActiveFilter, coursesPage]);

  const loadEnrollments = useCallback(async () => {
    if (!selectedCourseId) {
      setEnrollments([]);
      return;
    }
    setLoadingEnrollments(true);
    try {
      const [enrList, studentList] = await Promise.all([
        coursesApi.listEnrollments(selectedCourseId),
        usersApi.listActiveByRole('STUDENT'),
      ]);
      setEnrollments(enrList);
      setActiveStudents(studentList);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load enrollments.',
      });
    } finally {
      setLoadingEnrollments(false);
    }
  }, [selectedCourseId]);

  const loadAttendance = useCallback(async () => {
    setLoadingAtt(true);
    try {
      const res = await attendanceApi.query({
        courseId: attCourseId || undefined,
        status: attStatus,
        from: attFrom ? new Date(`${attFrom}T00:00:00.000Z`).toISOString() : undefined,
        to: attTo ? new Date(`${attTo}T23:59:59.999Z`).toISOString() : undefined,
        search: attSearch || undefined,
        page: attPage,
        size: 15,
      });
      setAttRecords(res.content);
      setAttTotalPages(res.totalPages);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load attendance records.',
      });
    } finally {
      setLoadingAtt(false);
    }
  }, [attCourseId, attStatus, attFrom, attTo, attSearch, attPage]);

  const loadAudit = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const res = await auditApi.list({
        action: auditActionFilter || undefined,
        page: auditPage,
        size: 20,
      });
      setAuditEvents(res.content);
      setAuditTotalPages(res.totalPages);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Failed to load audit trail.',
      });
    } finally {
      setLoadingAudit(false);
    }
  }, [auditActionFilter, auditPage]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (activeTab === 'enrollments') {
      void loadEnrollments();
    }
  }, [activeTab, loadEnrollments]);

  useEffect(() => {
    if (activeTab === 'attendance') {
      void loadAttendance();
    }
  }, [activeTab, loadAttendance]);

  useEffect(() => {
    if (activeTab === 'audit') {
      void loadAudit();
    }
  }, [activeTab, loadAudit]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (newUserName.trim().length < 2) errors.fullName = 'Full name must be at least 2 characters.';
    if (!newUserEmail.trim() || !newUserEmail.includes('@')) errors.email = 'Valid email is required.';
    if (!newUserRole) errors.role = 'Please select a role.';
    if (newUserPassword.length < 8) errors.password = 'Password must be at least 8 characters.';

    if (Object.keys(errors).length > 0) {
      setUserFormErrors(errors);
      return;
    }

    setSavingUser(true);
    setUserFormErrors({});
    try {
      await usersApi.create({
        fullName: newUserName.trim(),
        email: newUserEmail.trim(),
        studentOrStaffId: newUserStaffId.trim() || undefined,
        role: newUserRole as UserRole,
        password: newUserPassword,
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserStaffId('');
      setNewUserRole('');
      setNewUserPassword('');
      setToast({ type: 'success', text: 'User created successfully.' });
      await Promise.all([loadUsers(), loadCourses()]);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setUserFormErrors(err.fieldErrors);
        setToast({ type: 'error', text: err.message });
      }
    } finally {
      setSavingUser(false);
    }
  };

  const openEditUser = (u: User) => {
    setEditingUser(u);
    setEditUserName(u.fullName);
    setEditUserEmail(u.email);
    setEditUserStaffId(u.studentOrStaffId ?? '');
    setEditUserRole(u.role);
    setEditUserActive(u.active);
    setEditUserPassword('');
    setEditUserErrors({});
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditUserErrors({});
    try {
      await usersApi.update(editingUser.id, {
        fullName: editUserName.trim(),
        email: editUserEmail.trim(),
        studentOrStaffId: editUserStaffId.trim() || undefined,
        role: editUserRole,
        active: editUserActive,
        newPassword: editUserPassword || undefined,
      });
      setEditingUser(null);
      setToast({ type: 'success', text: 'User updated successfully.' });
      await Promise.all([loadUsers(), loadCourses()]);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setEditUserErrors(err.fieldErrors);
        setToast({ type: 'error', text: err.message });
      }
    }
  };

  const handleToggleUserActive = async (u: User) => {
    try {
      await usersApi.update(u.id, {
        fullName: u.fullName,
        email: u.email,
        studentOrStaffId: u.studentOrStaffId ?? undefined,
        role: u.role,
        active: !u.active,
      });
      setToast({
        type: 'success',
        text: !u.active ? `${u.fullName} reactivated.` : `${u.fullName} deactivated.`,
      });
      await loadUsers();
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to update user status.',
      });
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (newCourseCode.trim().length < 2) errors.code = 'Course code must be at least 2 characters.';
    if (newCourseTitle.trim().length < 2) errors.title = 'Course title must be at least 2 characters.';
    if (newCourseTerm.trim().length < 2) errors.term = 'Term is required.';
    if (!newCourseInstructorId) errors.instructorId = 'Please select an active instructor.';

    if (Object.keys(errors).length > 0) {
      setCourseFormErrors(errors);
      return;
    }

    setSavingCourse(true);
    setCourseFormErrors({});
    try {
      await coursesApi.create({
        code: newCourseCode.trim(),
        title: newCourseTitle.trim(),
        term: newCourseTerm.trim(),
        instructorId: newCourseInstructorId,
      });
      setNewCourseCode('');
      setNewCourseTitle('');
      setNewCourseTerm('');
      setNewCourseInstructorId('');
      setToast({ type: 'success', text: 'Course created successfully.' });
      await loadCourses();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setCourseFormErrors(err.fieldErrors);
        setToast({ type: 'error', text: err.message });
      }
    } finally {
      setSavingCourse(false);
    }
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setEditCourseCode(c.code);
    setEditCourseTitle(c.title);
    setEditCourseTerm(c.term);
    setEditCourseInstructorId(c.instructorId);
    setEditCourseActive(c.active);
    setEditCourseErrors({});
  };

  const handleUpdateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse) return;
    setEditCourseErrors({});
    try {
      await coursesApi.update(editingCourse.id, {
        code: editCourseCode.trim(),
        title: editCourseTitle.trim(),
        term: editCourseTerm.trim(),
        instructorId: editCourseInstructorId,
        active: editCourseActive,
      });
      setEditingCourse(null);
      setToast({ type: 'success', text: 'Course updated successfully.' });
      await loadCourses();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setEditCourseErrors(err.fieldErrors);
        setToast({ type: 'error', text: err.message });
      }
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !selectedStudentId) return;
    setSavingEnrollment(true);
    try {
      await coursesApi.enrollStudent(selectedCourseId, selectedStudentId);
      setSelectedStudentId('');
      setToast({ type: 'success', text: 'Student enrolled successfully.' });
      await Promise.all([loadEnrollments(), loadCourses()]);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to enroll student.',
      });
    } finally {
      setSavingEnrollment(false);
    }
  };

  const handleToggleEnrollment = async (enrollment: Enrollment) => {
    try {
      await coursesApi.updateEnrollmentStatus(enrollment.id, !enrollment.active);
      setToast({
        type: 'success',
        text: !enrollment.active ? 'Enrollment reactivated.' : 'Student dropped from course.',
      });
      await Promise.all([loadEnrollments(), loadCourses()]);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof ApiRequestError ? err.message : 'Unable to update enrollment.',
      });
    }
  };

  const handleExportCsv = async () => {
    if (!attCourseId) {
      setToast({ type: 'error', text: 'Select a specific course to export its CSV.' });
      return;
    }
    try {
      const { blob, filename } = await attendanceApi.exportCourseCsv(attCourseId, {
        status: attStatus,
        from: attFrom ? new Date(`${attFrom}T00:00:00.000Z`).toISOString() : undefined,
        to: attTo ? new Date(`${attTo}T23:59:59.999Z`).toISOString() : undefined,
        search: attSearch || undefined,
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
        text: err instanceof ApiRequestError ? err.message : 'CSV export failed.',
      });
    }
  };

  const showOnboardingGuide = usersTotal <= 1 || coursesTotal === 0;
  const activeEnrolledIds = new Set(enrollments.filter((e) => e.active).map((e) => e.studentId));
  const enrollableStudents = activeStudents.filter((s) => !activeEnrolledIds.has(s.id));

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'users', label: 'Users', icon: <Users className="h-4 w-4" aria-hidden="true" /> },
    { id: 'courses', label: 'Courses', icon: <BookOpen className="h-4 w-4" aria-hidden="true" /> },
    { id: 'enrollments', label: 'Enrollments', icon: <UserPlus className="h-4 w-4" aria-hidden="true" /> },
    { id: 'attendance', label: 'Attendance', icon: <ClipboardList className="h-4 w-4" aria-hidden="true" /> },
    { id: 'audit', label: 'Audit Log', icon: <History className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <Layout title="Administrator Console" subtitle="Manage users, courses, enrollments, and system audits">
      <ToastBanner message={toast} onDismiss={() => setToast(null)} />

      {showOnboardingGuide && (
        <section
          aria-label="First-run setup guide"
          className="mb-6 rounded-2xl border border-blue-200 bg-blue-50 p-5 text-blue-950"
        >
          <h2 className="text-base font-semibold">Getting Started with Attendly</h2>
          <p className="mt-1 text-sm text-blue-900">
            Your workspace starts clean with zero sample data. Follow these steps to set up your first class:
          </p>
          <ol className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <li className="rounded-xl bg-white/80 p-3 border border-blue-100">
              <span className="font-semibold">1. Add Users</span>
              <p className="mt-0.5 text-xs text-slate-600">
                Create at least one <strong>INSTRUCTOR</strong> and one or more <strong>STUDENT</strong> accounts in the Users tab.
              </p>
            </li>
            <li className="rounded-xl bg-white/80 p-3 border border-blue-100">
              <span className="font-semibold">2. Create a Course</span>
              <p className="mt-0.5 text-xs text-slate-600">
                Open the Courses tab and assign an active instructor to your course.
              </p>
            </li>
            <li className="rounded-xl bg-white/80 p-3 border border-blue-100">
              <span className="font-semibold">3. Enroll Students</span>
              <p className="mt-0.5 text-xs text-slate-600">
                Open Enrollments to add active students so they can scan QR codes during sessions.
              </p>
            </li>
          </ol>
        </section>
      )}

      <nav aria-label="Admin sections" className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${active
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {activeTab === 'users' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Create User
            </h2>
            <form onSubmit={(e) => void handleCreateUser(e)} noValidate className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="new-user-name" className="block text-xs font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  id="new-user-name"
                  type="text"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {userFormErrors.fullName && (
                  <p className="mt-1 text-xs text-rose-700">{userFormErrors.fullName}</p>
                )}
              </div>

              <div>
                <label htmlFor="new-user-email" className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="new-user-email"
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {userFormErrors.email && (
                  <p className="mt-1 text-xs text-rose-700">{userFormErrors.email}</p>
                )}
              </div>

              <div>
                <label htmlFor="new-user-id" className="block text-xs font-medium text-slate-700">
                  Student / Staff ID <span className="text-slate-400">(optional)</span>
                </label>
                <input
                  id="new-user-id"
                  type="text"
                  value={newUserStaffId}
                  onChange={(e) => setNewUserStaffId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {userFormErrors.studentOrStaffId && (
                  <p className="mt-1 text-xs text-rose-700">{userFormErrors.studentOrStaffId}</p>
                )}
              </div>

              <div>
                <label htmlFor="new-user-role" className="block text-xs font-medium text-slate-700">
                  Role
                </label>
                <select
                  id="new-user-role"
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole | '')}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Select role --</option>
                  <option value="STUDENT">Student</option>
                  <option value="INSTRUCTOR">Instructor</option>
                  <option value="ADMIN">Admin</option>
                </select>
                {userFormErrors.role && (
                  <p className="mt-1 text-xs text-rose-700">{userFormErrors.role}</p>
                )}
              </div>

              <div>
                <label htmlFor="new-user-password" className="block text-xs font-medium text-slate-700">
                  Initial Password
                </label>
                <input
                  id="new-user-password"
                  type="password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {userFormErrors.password && (
                  <p className="mt-1 text-xs text-rose-700">{userFormErrors.password}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingUser}
                className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {savingUser ? 'Creating…' : 'Create User'}
              </button>
            </form>
          </section>

          <section className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <label htmlFor="user-search" className="sr-only">Search users</label>
                <input
                  id="user-search"
                  type="search"
                  placeholder="Search name, email, or ID…"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUsersPage(0);
                  }}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="user-role-filter" className="sr-only">Filter by role</label>
                <select
                  id="user-role-filter"
                  value={userRoleFilter}
                  onChange={(e) => {
                    setUserRoleFilter(e.target.value as UserRole | '');
                    setUsersPage(0);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All roles</option>
                  <option value="ADMIN">Admin</option>
                  <option value="INSTRUCTOR">Instructor</option>
                  <option value="STUDENT">Student</option>
                </select>
              </div>
              <div>
                <label htmlFor="user-active-filter" className="sr-only">Filter by status</label>
                <select
                  id="user-active-filter"
                  value={userActiveFilter}
                  onChange={(e) => {
                    setUserActiveFilter(e.target.value);
                    setUsersPage(0);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All statuses</option>
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </div>
            </div>

            {loadingUsers ? (
              <LoadingSkeleton rows={5} label="Loading users" />
            ) : users.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No matching users"
                description="Create instructors or students using the form on the left, or adjust your search filters."
              />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{u.fullName}</div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{u.studentOrStaffId ?? '—'}</td>
                        <td className="px-4 py-3">
                          <RoleBadge role={u.role} />
                        </td>
                        <td className="px-4 py-3">
                          <ActiveBadge active={u.active} />
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Edit
                          </button>
                          {u.id !== currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => void handleToggleUserActive(u)}
                              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {u.active ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {usersTotalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                    <span>
                      Page {usersPage + 1} of {usersTotalPages} ({usersTotal} total)
                    </span>
                    <div className="space-x-2">
                      <button
                        type="button"
                        disabled={usersPage === 0}
                        onClick={() => setUsersPage((p) => p - 1)}
                        className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={usersPage + 1 >= usersTotalPages}
                        onClick={() => setUsersPage((p) => p + 1)}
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

      {activeTab === 'courses' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Create Course
            </h2>
            <form onSubmit={(e) => void handleCreateCourse(e)} noValidate className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="new-course-code" className="block text-xs font-medium text-slate-700">
                  Course Code
                </label>
                <input
                  id="new-course-code"
                  type="text"
                  value={newCourseCode}
                  onChange={(e) => setNewCourseCode(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {courseFormErrors.code && (
                  <p className="mt-1 text-xs text-rose-700">{courseFormErrors.code}</p>
                )}
              </div>

              <div>
                <label htmlFor="new-course-title" className="block text-xs font-medium text-slate-700">
                  Course Title
                </label>
                <input
                  id="new-course-title"
                  type="text"
                  value={newCourseTitle}
                  onChange={(e) => setNewCourseTitle(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {courseFormErrors.title && (
                  <p className="mt-1 text-xs text-rose-700">{courseFormErrors.title}</p>
                )}
              </div>

              <div>
                <label htmlFor="new-course-term" className="block text-xs font-medium text-slate-700">
                  Academic Term
                </label>
                <input
                  id="new-course-term"
                  type="text"
                  value={newCourseTerm}
                  onChange={(e) => setNewCourseTerm(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {courseFormErrors.term && (
                  <p className="mt-1 text-xs text-rose-700">{courseFormErrors.term}</p>
                )}
              </div>

              <div>
                <label htmlFor="new-course-instructor" className="block text-xs font-medium text-slate-700">
                  Assigned Instructor
                </label>
                <select
                  id="new-course-instructor"
                  value={newCourseInstructorId}
                  onChange={(e) => setNewCourseInstructorId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Select instructor --</option>
                  {activeInstructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.fullName} ({inst.email})
                    </option>
                  ))}
                </select>
                {activeInstructors.length === 0 && (
                  <p className="mt-1 text-xs text-amber-800">
                    No active instructors exist yet. Create an Instructor in the Users tab first.
                  </p>
                )}
                {courseFormErrors.instructorId && (
                  <p className="mt-1 text-xs text-rose-700">{courseFormErrors.instructorId}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingCourse}
                className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {savingCourse ? 'Creating…' : 'Create Course'}
              </button>
            </form>
          </section>

          <section className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <label htmlFor="course-search" className="sr-only">Search courses</label>
                <input
                  id="course-search"
                  type="search"
                  placeholder="Search code, title, or term…"
                  value={courseSearch}
                  onChange={(e) => {
                    setCourseSearch(e.target.value);
                    setCoursesPage(0);
                  }}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="course-active-filter" className="sr-only">Filter courses by status</label>
                <select
                  id="course-active-filter"
                  value={courseActiveFilter}
                  onChange={(e) => {
                    setCourseActiveFilter(e.target.value);
                    setCoursesPage(0);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All statuses</option>
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </div>
            </div>

            {loadingCourses ? (
              <LoadingSkeleton rows={4} label="Loading courses" />
            ) : courses.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No courses created yet"
                description="Create your first course on the left and assign an active instructor."
              />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Course</th>
                      <th className="px-4 py-3">Term</th>
                      <th className="px-4 py-3">Instructor</th>
                      <th className="px-4 py-3">Enrolled</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {courses.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{c.code}</div>
                          <div className="text-xs text-slate-600">{c.title}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{c.term}</td>
                        <td className="px-4 py-3">
                          <div className="text-slate-900">{c.instructorName}</div>
                          <div className="text-xs text-slate-500">{c.instructorEmail}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{c.enrolledCount}</td>
                        <td className="px-4 py-3">
                          <ActiveBadge active={c.active} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openEditCourse(c)}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCourseId(c.id);
                              setActiveTab('enrollments');
                            }}
                            className="rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
                          >
                            Enrollments
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {coursesTotalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                    <span>
                      Page {coursesPage + 1} of {coursesTotalPages}
                    </span>
                    <div className="space-x-2">
                      <button
                        type="button"
                        disabled={coursesPage === 0}
                        onClick={() => setCoursesPage((p) => p - 1)}
                        className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={coursesPage + 1 >= coursesTotalPages}
                        onClick={() => setCoursesPage((p) => p + 1)}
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

      {activeTab === 'enrollments' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="enrollment-course-select" className="block text-sm font-medium text-slate-800">
                  Select Course
                </label>
                <select
                  id="enrollment-course-select"
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Choose a course --</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title} ({c.term})
                    </option>
                  ))}
                </select>
              </div>

              {selectedCourseId && (
                <form onSubmit={(e) => void handleEnrollStudent(e)} className="flex items-end gap-2">
                  <div className="flex-1">
                    <label htmlFor="enroll-student-select" className="block text-sm font-medium text-slate-800">
                      Enroll Active Student
                    </label>
                    <select
                      id="enroll-student-select"
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">-- Select student --</option>
                      {enrollableStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={!selectedStudentId || savingEnrollment}
                    className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {savingEnrollment ? 'Enrolling…' : 'Enroll'}
                  </button>
                </form>
              )}
            </div>
          </div>

          {!selectedCourseId ? (
            <EmptyState
              icon={<UserPlus className="h-5 w-5" />}
              title="Select a course to manage enrollments"
              description="Choose a course above to view its roster, enroll active students, or drop existing enrollments."
            />
          ) : loadingEnrollments ? (
            <LoadingSkeleton rows={4} label="Loading enrollments" />
          ) : enrollments.length === 0 ? (
            <EmptyState
              icon={<UserPlus className="h-5 w-5" />}
              title="No students enrolled yet"
              description="Select an active student above to enroll them into this course."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Student ID</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enrollments.map((enr) => (
                    <tr key={enr.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{enr.studentName}</div>
                        <div className="text-xs text-slate-500">{enr.studentEmail}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{enr.studentOrStaffId ?? '—'}</td>
                      <td className="px-4 py-3">
                        <ActiveBadge active={enr.active} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleEnrollment(enr)}
                          className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {enr.active ? 'Drop' : 'Re-enroll'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <label htmlFor="att-course" className="block text-xs font-medium text-slate-700">Course</label>
              <select
                id="att-course"
                value={attCourseId}
                onChange={(e) => {
                  setAttCourseId(e.target.value);
                  setAttPage(0);
                }}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">All courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="att-status" className="block text-xs font-medium text-slate-700">Status</label>
              <select
                id="att-status"
                value={attStatus}
                onChange={(e) => {
                  setAttStatus(e.target.value as AttendanceStatus | '');
                  setAttPage(0);
                }}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">All statuses</option>
                <option value="PRESENT">PRESENT</option>
                <option value="LATE">LATE</option>
                <option value="ABSENT">ABSENT</option>
              </select>
            </div>
            <div>
              <label htmlFor="att-from" className="block text-xs font-medium text-slate-700">From</label>
              <input
                id="att-from"
                type="date"
                value={attFrom}
                onChange={(e) => {
                  setAttFrom(e.target.value);
                  setAttPage(0);
                }}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="att-to" className="block text-xs font-medium text-slate-700">To</label>
              <input
                id="att-to"
                type="date"
                value={attTo}
                onChange={(e) => {
                  setAttTo(e.target.value);
                  setAttPage(0);
                }}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label htmlFor="att-search" className="block text-xs font-medium text-slate-700">Student Search</label>
              <input
                id="att-search"
                type="search"
                placeholder="Name, email, or ID…"
                value={attSearch}
                onChange={(e) => {
                  setAttSearch(e.target.value);
                  setAttPage(0);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={!attCourseId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>

          {loadingAtt ? (
            <LoadingSkeleton rows={5} label="Loading attendance records" />
          ) : attRecords.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="No attendance records found"
              description="Attendance records appear here once instructors run sessions and students check in."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Checked In (UTC)</th>
                    <th className="px-4 py-3">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attRecords.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{r.courseCode}</td>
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
              {attTotalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                  <span>Page {attPage + 1} of {attTotalPages}</span>
                  <div className="space-x-2">
                    <button
                      type="button"
                      disabled={attPage === 0}
                      onClick={() => setAttPage((p) => p - 1)}
                      className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={attPage + 1 >= attTotalPages}
                      onClick={() => setAttPage((p) => p + 1)}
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
      )}

      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <label htmlFor="audit-action-filter" className="text-xs font-medium text-slate-700">
              Filter Action
            </label>
            <select
              id="audit-action-filter"
              value={auditActionFilter}
              onChange={(e) => {
                setAuditActionFilter(e.target.value);
                setAuditPage(0);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All events</option>
              <option value="ADMIN_BOOTSTRAPPED">ADMIN_BOOTSTRAPPED</option>
              <option value="USER_CREATED">USER_CREATED</option>
              <option value="USER_UPDATED">USER_UPDATED</option>
              <option value="USER_DEACTIVATED">USER_DEACTIVATED</option>
              <option value="COURSE_CREATED">COURSE_CREATED</option>
              <option value="COURSE_UPDATED">COURSE_UPDATED</option>
              <option value="STUDENT_ENROLLED">STUDENT_ENROLLED</option>
              <option value="STUDENT_DROPPED">STUDENT_DROPPED</option>
              <option value="SESSION_STARTED">SESSION_STARTED</option>
              <option value="SESSION_ENDED">SESSION_ENDED</option>
              <option value="ATTENDANCE_RECORDED">ATTENDANCE_RECORDED</option>
              <option value="ATTENDANCE_UPDATED">ATTENDANCE_UPDATED</option>
            </select>
          </div>

          {loadingAudit ? (
            <LoadingSkeleton rows={5} label="Loading audit log" />
          ) : auditEvents.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No audit events found"
              description="System actions will appear here in chronological order."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Timestamp (UTC)</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {new Date(ev.createdAt).toISOString().replace('T', ' ').slice(0, 19)}Z
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{ev.actorName}</div>
                        <div className="text-xs text-slate-500">{ev.actorEmail}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{ev.action}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{ev.entityType}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {JSON.stringify(ev.metadata)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {auditTotalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                  <span>Page {auditPage + 1} of {auditTotalPages}</span>
                  <div className="space-x-2">
                    <button
                      type="button"
                      disabled={auditPage === 0}
                      onClick={() => setAuditPage((p) => p - 1)}
                      className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={auditPage + 1 >= auditTotalPages}
                      onClick={() => setAuditPage((p) => p + 1)}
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
      )}

      {editingUser && (
        <div role="dialog" aria-modal="true" aria-labelledby="edit-user-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="edit-user-title" className="text-lg font-semibold text-slate-900">Edit User</h2>
            <form onSubmit={(e) => void handleUpdateUser(e)} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="edit-user-name" className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  id="edit-user-name"
                  type="text"
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {editUserErrors.fullName && <p className="mt-1 text-xs text-rose-700">{editUserErrors.fullName}</p>}
              </div>
              <div>
                <label htmlFor="edit-user-email" className="block text-xs font-medium text-slate-700">Email</label>
                <input
                  id="edit-user-email"
                  type="email"
                  value={editUserEmail}
                  onChange={(e) => setEditUserEmail(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {editUserErrors.email && <p className="mt-1 text-xs text-rose-700">{editUserErrors.email}</p>}
              </div>
              <div>
                <label htmlFor="edit-user-id" className="block text-xs font-medium text-slate-700">Student / Staff ID</label>
                <input
                  id="edit-user-id"
                  type="text"
                  value={editUserStaffId}
                  onChange={(e) => setEditUserStaffId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-user-role" className="block text-xs font-medium text-slate-700">Role</label>
                <select
                  id="edit-user-role"
                  value={editUserRole}
                  onChange={(e) => setEditUserRole(e.target.value as UserRole)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="STUDENT">Student</option>
                  <option value="INSTRUCTOR">Instructor</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-user-password" className="block text-xs font-medium text-slate-700">
                  Reset Password <span className="text-slate-400">(leave blank to keep current)</span>
                </label>
                <input
                  id="edit-user-password"
                  type="password"
                  value={editUserPassword}
                  onChange={(e) => setEditUserPassword(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {editUserErrors.newPassword && <p className="mt-1 text-xs text-rose-700">{editUserErrors.newPassword}</p>}
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={editUserActive}
                  disabled={editingUser.id === currentUser?.id}
                  onChange={(e) => setEditUserActive(e.target.checked)}
                />
                <span>Account active</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingCourse && (
        <div role="dialog" aria-modal="true" aria-labelledby="edit-course-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="edit-course-title" className="text-lg font-semibold text-slate-900">Edit Course</h2>
            <form onSubmit={(e) => void handleUpdateCourse(e)} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="edit-course-code" className="block text-xs font-medium text-slate-700">Course Code</label>
                <input
                  id="edit-course-code"
                  type="text"
                  value={editCourseCode}
                  onChange={(e) => setEditCourseCode(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {editCourseErrors.code && <p className="mt-1 text-xs text-rose-700">{editCourseErrors.code}</p>}
              </div>
              <div>
                <label htmlFor="edit-course-title-input" className="block text-xs font-medium text-slate-700">Course Title</label>
                <input
                  id="edit-course-title-input"
                  type="text"
                  value={editCourseTitle}
                  onChange={(e) => setEditCourseTitle(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {editCourseErrors.title && <p className="mt-1 text-xs text-rose-700">{editCourseErrors.title}</p>}
              </div>
              <div>
                <label htmlFor="edit-course-term" className="block text-xs font-medium text-slate-700">Term</label>
                <input
                  id="edit-course-term"
                  type="text"
                  value={editCourseTerm}
                  onChange={(e) => setEditCourseTerm(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-course-instructor" className="block text-xs font-medium text-slate-700">Instructor</label>
                <select
                  id="edit-course-instructor"
                  value={editCourseInstructorId}
                  onChange={(e) => setEditCourseInstructorId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {activeInstructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.fullName} ({inst.email})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={editCourseActive}
                  onChange={(e) => setEditCourseActive(e.target.checked)}
                />
                <span>Course active</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCourse(null)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
};
