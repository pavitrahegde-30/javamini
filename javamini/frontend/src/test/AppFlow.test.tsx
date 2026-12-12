import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Attendly Frontend Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.history.pushState({}, '', '/');
  });

  it('routes to first-run setup when uninitialized, initializes empty, and preserves inputs on validation error', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/setup/status')) {
        return jsonResponse({ initialized: false });
      }
      return jsonResponse({ message: 'Not found' }, 404);
    });

    render(<App />);

    expect(await screen.findByRole('heading', { name: /Welcome to Attendly/i })).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Full Name/i) as HTMLInputElement;
    const emailInput = screen.getByLabelText(/Administrator Email/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^Password$/i) as HTMLInputElement;
    const confirmInput = screen.getByLabelText(/Confirm Password/i) as HTMLInputElement;

    // Verify clean empty form initialization
    expect(nameInput.value).toBe('');
    expect(emailInput.value).toBe('');
    expect(passwordInput.value).toBe('');
    expect(confirmInput.value).toBe('');

    const user = userEvent.setup({ delay: null });
    await user.type(nameInput, 'Ada Lovelace');
    await user.type(emailInput, 'invalid-email');
    await user.type(passwordInput, 'short');
    await user.type(confirmInput, 'different');
    await user.click(screen.getByRole('button', { name: /Create Initial Administrator/i }));

    expect(await screen.findByText(/Please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/Password must be at least 8 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/Passwords do not match/i)).toBeInTheDocument();

    // Inputs are preserved on validation failure
    expect(nameInput.value).toBe('Ada Lovelace');
    expect(emailInput.value).toBe('invalid-email');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('routes directly to Sign In when already initialized and preserves login input on error', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/setup/status')) {
        return jsonResponse({ initialized: true });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        return jsonResponse({ message: 'Session invalid' }, 401);
      }
      if (url.endsWith('/api/v1/auth/login')) {
        return jsonResponse({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' }, 401);
      }
      return jsonResponse({}, 404);
    });

    render(<App />);

    expect(await screen.findByRole('heading', { name: /Sign in to Attendly/i })).toBeInTheDocument();

    const emailInput = screen.getByLabelText(/Email Address/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/Password/i) as HTMLInputElement;
    expect(emailInput.value).toBe('');
    expect(passwordInput.value).toBe('');

    const user = userEvent.setup({ delay: null });
    await user.type(emailInput, 'user@attendly.edu');
    await user.type(passwordInput, 'wrongpass');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(emailInput.value).toBe('user@attendly.edu');
  });

  it('renders Admin Console with first-run empty-state guide when authenticated as ADMIN', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/setup/status')) {
        return jsonResponse({ initialized: true });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        return jsonResponse({
          accessToken: 'jwt-admin',
          expiresInSeconds: 900,
          user: {
            id: 'u-1',
            email: 'admin@attendly.edu',
            fullName: 'System Admin',
            studentOrStaffId: null,
            role: 'ADMIN',
            active: true,
            createdAt: '2026-12-12T10:00:00Z',
            updatedAt: '2026-12-12T10:00:00Z',
          },
        });
      }
      if (url.includes('/api/v1/users/active')) {
        return jsonResponse([]);
      }
      if (url.includes('/api/v1/users')) {
        return jsonResponse({ content: [], page: 0, size: 15, totalElements: 1, totalPages: 1 });
      }
      if (url.includes('/api/v1/courses')) {
        return jsonResponse({ content: [], page: 0, size: 15, totalElements: 0, totalPages: 0 });
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByRole('heading', { name: /Administrator Console/i })).toBeInTheDocument();
    expect(screen.getByText(/Getting Started with Attendly/i)).toBeInTheDocument();
  });

  it('handles Student check-in success, distinct error states, and safe camera fallback', async () => {
    let checkInAttempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/setup/status')) {
        return jsonResponse({ initialized: true });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        return jsonResponse({
          accessToken: 'jwt-student',
          expiresInSeconds: 900,
          user: {
            id: 's-1',
            email: 'alice@attendly.edu',
            fullName: 'Alice Student',
            studentOrStaffId: 'STU-1',
            role: 'STUDENT',
            active: true,
            createdAt: '2026-12-12T10:00:00Z',
            updatedAt: '2026-12-12T10:00:00Z',
          },
        });
      }
      if (url.includes('/api/v1/courses')) {
        return jsonResponse({
          content: [
            {
              id: 'c-1',
              code: 'CS101',
              title: 'Systems',
              term: 'Fall 2026',
              instructorId: 'i-1',
              instructorName: 'Prof. Ada',
              instructorEmail: 'ada@attendly.edu',
              active: true,
              enrolledCount: 1,
              createdAt: '2026-12-12T10:00:00Z',
              updatedAt: '2026-12-12T10:00:00Z',
            },
          ],
          page: 0,
          size: 50,
          totalElements: 1,
          totalPages: 1,
        });
      }
      if (url.includes('/api/v1/sessions/open')) {
        return jsonResponse([]);
      }
      if (url.endsWith('/api/v1/attendance/check-in') && init?.method === 'POST') {
        checkInAttempt++;
        if (checkInAttempt === 1) {
          return jsonResponse(
            {
              code: 'EXPIRED_CODE',
              message: 'This QR code has expired. Please scan the latest code displayed by your instructor.',
            },
            410
          );
        }
        return jsonResponse(
          {
            id: 'rec-1',
            sessionId: 'ses-1',
            courseId: 'c-1',
            courseCode: 'CS101',
            courseTitle: 'Systems',
            sessionStartedAt: '2026-12-12T10:00:00Z',
            studentId: 's-1',
            studentName: 'Alice Student',
            studentEmail: 'alice@attendly.edu',
            studentOrStaffId: 'STU-1',
            status: 'PRESENT',
            checkInMethod: 'MANUAL_CODE',
            checkedInAt: '2026-12-12T10:01:00Z',
            recordedById: 's-1',
            recordedByName: 'Alice Student',
            note: null,
          },
          201
        );
      }
      if (url.includes('/api/v1/attendance')) {
        return jsonResponse({ content: [], page: 0, size: 15, totalElements: 0, totalPages: 0 });
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByRole('heading', { name: /Student Portal/i })).toBeInTheDocument();

    const user = userEvent.setup({ delay: null });
    const codeInput = screen.getByLabelText(/Attendance Code/i) as HTMLInputElement;
    expect(codeInput.value).toBe('');

    // First attempt returns expired error and preserves input
    await user.type(codeInput, 'expired-token-xyz');
    await user.click(screen.getByRole('button', { name: /Submit Code/i }));

    const expiredAlerts = await screen.findAllByText(/This QR code has expired/i);
    expect(expiredAlerts.length).toBeGreaterThanOrEqual(1);
    expect(codeInput.value).toBe('expired-token-xyz');

    // Second attempt succeeds
    await user.clear(codeInput);
    await user.type(codeInput, 'valid-token-abc');
    await user.click(screen.getByRole('button', { name: /Submit Code/i }));

    await waitFor(() => {
      expect(screen.getByText(/Check-in confirmed/i)).toBeInTheDocument();
    });
    expect(codeInput.value).toBe('');

    // Clicking Scan QR Code without camera API falls back gracefully without crashing
    await user.click(screen.getByRole('button', { name: /Scan QR Code/i }));
    expect(await screen.findByText(/Camera unavailable/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Enter Code Manually/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
