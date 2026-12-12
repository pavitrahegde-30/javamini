import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { InstructorDashboard } from './pages/InstructorDashboard';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { StudentDashboard } from './pages/StudentDashboard';

export const AppRoutes: React.FC = () => {
  const { user, initialized, loading } = useAuth();

  if (loading || initialized === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50" role="status" aria-live="polite">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-slate-600">Loading Attendly…</p>
        </div>
      </div>
    );
  }

  if (!initialized) {
    return (
      <Routes>
        <Route path="/setup" element={<SetupPage />} />
        <Route path="*" element={<Navigate to="/setup" replace />} />
      </Routes>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const defaultRoute =
    user.role === 'ADMIN'
      ? '/admin'
      : user.role === 'INSTRUCTOR'
      ? '/instructor'
      : '/student';

  return (
    <Routes>
      <Route
        path="/admin"
        element={user.role === 'ADMIN' ? <AdminDashboard /> : <Navigate to={defaultRoute} replace />}
      />
      <Route
        path="/instructor"
        element={user.role === 'INSTRUCTOR' ? <InstructorDashboard /> : <Navigate to={defaultRoute} replace />}
      />
      <Route
        path="/student"
        element={user.role === 'STUDENT' ? <StudentDashboard /> : <Navigate to={defaultRoute} replace />}
      />
      <Route path="*" element={<Navigate to={defaultRoute} replace />} />
    </Routes>
  );
};

export const App: React.FC = () => (
  <BrowserRouter>
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  </BrowserRouter>
);

export default App;
