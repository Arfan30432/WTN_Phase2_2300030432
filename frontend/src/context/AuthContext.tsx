import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, clearStoredAuth, getStoredTokens, storeAuth } from '@/lib/api';
import type { Role, User } from '@/types/hms';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasRole: (...roles: Role[]) => boolean;
  primaryRole: Role | null;
  dashboardPath: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getDashboardPath(user: User | null): string {
  if (!user) return '/login';
  if (user.roles.includes('ADMIN')) return '/dashboard/admin';
  if (user.roles.includes('DOCTOR')) return '/dashboard/doctor';
  if (user.roles.includes('RECEPTIONIST')) return '/dashboard/receptionist';
  if (user.roles.includes('BILLING_STAFF')) return '/dashboard/billing';
  return '/dashboard/patient';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem('medicare_hms_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ data: User }>('/api/auth/profile');
      setUser(res.data);
      localStorage.setItem('medicare_hms_user', JSON.stringify(res.data));
    } catch {
      clearStoredAuth();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ accessToken: string; refreshToken: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      skipAuth: true,
    });
    storeAuth(res.accessToken, res.refreshToken, res.user);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: Record<string, unknown>) => {
    const res = await apiRequest<{ accessToken: string; refreshToken: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
    storeAuth(res.accessToken, res.refreshToken, res.user);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    const { refreshToken } = getStoredTokens();
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', body: { refreshToken } });
    } catch {
      // ignore
    }
    clearStoredAuth();
    setUser(null);
  };

  const hasRole = (...roles: Role[]) => Boolean(user && user.roles.some((r) => roles.includes(r)));
  const primaryRole: Role | null = user?.roles?.[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshProfile,
        hasRole,
        primaryRole,
        dashboardPath: getDashboardPath(user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
