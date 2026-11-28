import { api } from '@/lib/api/client';
import type { AuthUser, MeResponse } from '@/lib/api/domain';

export interface LoginResponse {
  user: AuthUser;
  accessToken: string;
  expiresAt?: string;
}

export interface RefreshResponse {
  accessToken: string;
  user?: AuthUser;
  expiresAt?: string;
}

export interface RegisterResponse {
  user: AuthUser;
  accessToken?: string;
  expiresAt?: string;
}

export const authApi = {
  login: (email: string, password: string, mfaCode?: string) =>
    api.post<LoginResponse>('/auth/login', { email, password, mfaCode }),
  refresh: () => api.post<RefreshResponse>('/auth/refresh', {}),
  logout: () => api.post<{ loggedOut: boolean }>('/auth/logout', {}),
  me: () => api.get<MeResponse>('/auth/me'),
  register: (input: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    organizationName: string;
    phone?: string;
  }) => api.post<RegisterResponse>('/auth/register', input),
  forgotPassword: (email: string) =>
    api.post<{ status: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) =>
    api.post<{ status: string }>('/auth/reset-password', { token, password }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<{ status: string }>('/auth/change-password', { currentPassword, newPassword }),
};
