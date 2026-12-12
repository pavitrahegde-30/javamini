import React, { useState } from 'react';
import { QrCode, ShieldCheck } from 'lucide-react';
import { ApiRequestError } from '../api/client';
import { useAuth } from '../context/AuthContext';

export const SetupPage: React.FC = () => {
  const { setupInitialAdmin } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [studentOrStaffId, setStudentOrStaffId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (fullName.trim().length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!email.trim() || !email.includes('@')) {
      errors.email = 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setGeneralError(null);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setGeneralError(null);
    try {
      await setupInitialAdmin({
        fullName: fullName.trim(),
        email: email.trim(),
        studentOrStaffId: studentOrStaffId.trim() || undefined,
        password,
      });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setFieldErrors(err.fieldErrors);
        setGeneralError(err.message);
      } else {
        setGeneralError('Unable to complete initial setup. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white shadow">
            <QrCode className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome to Attendly</h1>
          <p className="mt-1 text-sm text-slate-600">
            First-run setup: create the initial administrator account. This screen locks permanently once saved.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <span>
              No accounts exist yet. After creating the initial administrator, sign in using these credentials to configure instructors, students, and courses.
            </span>
          </div>

          {generalError && (
            <div role="alert" className="mb-4 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">
              {generalError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            <div>
              <label htmlFor="setup-full-name" className="block text-sm font-medium text-slate-800">
                Full Name
              </label>
              <input
                id="setup-full-name"
                name="fullName"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.fullName)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-brand-600"
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs text-rose-700">{fieldErrors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="setup-email" className="block text-sm font-medium text-slate-800">
                Administrator Email
              </label>
              <input
                id="setup-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-brand-600"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-rose-700">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="setup-staff-id" className="block text-sm font-medium text-slate-800">
                Staff ID <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="setup-staff-id"
                name="studentOrStaffId"
                type="text"
                value={studentOrStaffId}
                onChange={(e) => setStudentOrStaffId(e.target.value)}
                aria-invalid={Boolean(fieldErrors.studentOrStaffId)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-brand-600"
              />
              {fieldErrors.studentOrStaffId && (
                <p className="mt-1 text-xs text-rose-700">{fieldErrors.studentOrStaffId}</p>
              )}
            </div>

            <div>
              <label htmlFor="setup-password" className="block text-sm font-medium text-slate-800">
                Password
              </label>
              <input
                id="setup-password"
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-brand-600"
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-rose-700">{fieldErrors.password}</p>
              )}
            </div>

            <div>
              <label htmlFor="setup-confirm-password" className="block text-sm font-medium text-slate-800">
                Confirm Password
              </label>
              <input
                id="setup-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-brand-600"
              />
              {fieldErrors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-700">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60 transition"
            >
              {submitting ? 'Creating Administrator…' : 'Create Initial Administrator'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
