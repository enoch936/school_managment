'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  setAccessToken,
  setActiveOrganizationId,
  setActiveSchoolId,
  setActiveCampusId,
  setActiveAcademicYearId,
  setRefreshHandler,
} from '@/lib/api/client';
import type { AuthUser } from '@/lib/api/domain';
import { useAuthStore } from '@/lib/auth/store';
import { authApi } from '@/features/auth/api';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, mfaCode?: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  organizationName: string;
  phone?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const activeOrganizationId = useAuthStore((state) => state.activeOrganizationId);
  const activeSchoolId = useAuthStore((state) => state.activeSchoolId);
  const activeCampusId = useAuthStore((state) => state.activeCampusId);
  const activeAcademicYearId = useAuthStore((state) => state.activeAcademicYearId);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setRefreshHandler(async () => {
      try {
        const result = await authApi.refresh();
        setAccessToken(result.accessToken);
        return true;
      } catch {
        return false;
      }
    });
    return () => setRefreshHandler(null);
  }, []);

  useEffect(() => {
    setActiveOrganizationId(activeOrganizationId);
    setActiveSchoolId(activeSchoolId);
    setActiveCampusId(activeCampusId);
    setActiveAcademicYearId(activeAcademicYearId);
  }, [activeOrganizationId, activeSchoolId, activeCampusId, activeAcademicYearId]);

  useEffect(() => {
    queryClient.removeQueries();
  }, [activeOrganizationId, activeSchoolId, activeCampusId, activeAcademicYearId, queryClient]);

  const refreshMe = useCallback(async () => {
    setIsLoading(true);
    try {
      const me = await authApi.me();
      const state = useAuthStore.getState();
      state.setUser(me.user);
      state.setPrincipal(me.principal);
    } catch {
      setAccessToken(null);
      useAuthStore.getState().reset();
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (email: string, password: string, mfaCode?: string) => {
    const result = await authApi.login(email, password, mfaCode);
    setAccessToken(result.accessToken);
    const me = await authApi.me();
    const state = useAuthStore.getState();
    state.setUser(result.user);
    state.setPrincipal(me.principal);
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const result = await authApi.register(input);
    if (result.accessToken) setAccessToken(result.accessToken);
    const me = await authApi.me();
    const state = useAuthStore.getState();
    state.setUser(result.user);
    state.setPrincipal(me.principal);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      useAuthStore.getState().reset();
      queryClient.clear();
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated,
      isLoading,
      login,
      register,
      logout,
      refreshMe,
      hasPermission,
    }),
    [user, isAuthenticated, isLoading, login, register, logout, refreshMe, hasPermission],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
