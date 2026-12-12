import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, type LoginPayload } from '../api/auth';
import { setAccessToken, setUnauthorizedHandler } from '../api/client';
import { setupApi, type InitialAdminPayload } from '../api/setup';
import type { User } from '../types/api';

interface AuthContextValue {
  user: User | null;
  initialized: boolean | null;
  loading: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  setupInitialAdmin: (payload: InitialAdminPayload) => Promise<User>;
  logout: () => Promise<void>;
  reloadBootstrapStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  const reloadBootstrapStatus = useCallback(async () => {
    setLoading(true);
    try {
      const status = await setupApi.status();
      setInitialized(status.initialized);
      if (status.initialized) {
        try {
          const auth = await authApi.refresh();
          setAccessToken(auth.accessToken);
          setUser(auth.user);
        } catch {
          setAccessToken(null);
          setUser(null);
        }
      } else {
        setAccessToken(null);
        setUser(null);
      }
    } catch {
      setInitialized(true);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAccessToken(null);
      setUser(null);
    });
    void reloadBootstrapStatus();
    return () => setUnauthorizedHandler(null);
  }, [reloadBootstrapStatus]);

  const login = useCallback(async (payload: LoginPayload) => {
    const auth = await authApi.login(payload);
    setAccessToken(auth.accessToken);
    setUser(auth.user);
    setInitialized(true);
    return auth.user;
  }, []);

  const setupInitialAdmin = useCallback(async (payload: InitialAdminPayload) => {
    const auth = await setupApi.createInitialAdmin(payload);
    setAccessToken(auth.accessToken);
    setUser(auth.user);
    setInitialized(true);
    return auth.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        initialized,
        loading,
        login,
        setupInitialAdmin,
        logout,
        reloadBootstrapStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
