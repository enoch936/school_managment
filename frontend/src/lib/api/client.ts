import { ApiEnvelope, ApiError, PaginationMeta } from './types';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL}/api/v1`
  : '/api/proxy';

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, unknown>;
  organizationId?: string | null;
  signal?: AbortSignal;
  skipRefresh?: boolean;
}

let accessToken: string | null = null;
let activeOrganizationId: string | null = null;
let activeSchoolId: string | null = null;
let activeCampusId: string | null = null;
let activeAcademicYearId: string | null = null;
let refreshHandler: (() => Promise<boolean>) | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setActiveOrganizationId(orgId: string | null): void {
  activeOrganizationId = orgId;
}

export function setActiveSchoolId(schoolId: string | null): void {
  activeSchoolId = schoolId;
}

export function setActiveCampusId(campusId: string | null): void {
  activeCampusId = campusId;
}

export function setActiveAcademicYearId(yearId: string | null): void {
  activeAcademicYearId = yearId;
}

export function setRefreshHandler(handler: (() => Promise<boolean>) | null): void {
  refreshHandler = handler;
  refreshInFlight = null;
}

export async function ensureAccessRefreshed(): Promise<boolean> {
  if (!refreshHandler) return false;
  if (!refreshInFlight) {
    refreshInFlight = Promise.resolve()
      .then(() => refreshHandler?.() ?? false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export function getRequestHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...extra };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (activeOrganizationId) headers['x-organization-id'] = activeOrganizationId;
  if (activeSchoolId) headers['x-school-id'] = activeSchoolId;
  if (activeCampusId) headers['x-campus-id'] = activeCampusId;
  if (activeAcademicYearId) headers['x-academic-year-id'] = activeAcademicYearId;
  return headers;
}

function buildUrl(path: string, query?: Record<string, unknown>): string {
  const url = new URL(
    `${BASE_URL}${path.startsWith('/') ? path : `/${path}`}`,
    typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
  );
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

export function resolveApiUrl(path: string, query?: Record<string, unknown>): string {
  if (/^https?:\/\//i.test(path)) {
    const url = new URL(path);
    if (query) {
      Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      });
    }
    return url.toString();
  }
  const relative = path.startsWith('/api/v1/') ? path.slice('/api/v1'.length) : path;
  return buildUrl(relative, query);
}

async function rawRequest<T>(path: string, options: RequestOptions): Promise<ApiEnvelope<T>> {
  const headers = getRequestHeaders();
  if (options.organizationId !== undefined && options.organizationId !== null) {
    headers['x-organization-id'] = options.organizationId;
  } else if (options.organizationId === null) {
    delete headers['x-organization-id'];
  }

  const response = await fetch(buildUrl(path, options.query), {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const text = await response.text();
  let json: ApiEnvelope<T> | { statusCode: number; code: string; message: string } | null = null;
  if (text) {
    try {
      json = JSON.parse(text) as
        ApiEnvelope<T> | { statusCode: number; code: string; message: string };
    } catch {
      throw new ApiError(
        response.status,
        'INVALID_RESPONSE',
        response.ok
          ? 'The server returned a malformed response'
          : text.slice(0, 200) || `Request failed with status ${response.status}`,
      );
    }
  }

  if (!response.ok) {
    const err = json as {
      statusCode?: number;
      code?: string;
      message?: string;
      details?: unknown;
    } | null;
    throw new ApiError(
      response.status,
      err?.code ?? 'ERROR',
      err?.message ?? `Request failed with status ${response.status}`,
      err?.details,
    );
  }

  return (json as ApiEnvelope<T>) ?? { success: true, data: undefined as T };
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    const result = await rawRequest<T>(path, options);
    return result.data;
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401 &&
      !options.skipRefresh &&
      refreshHandler &&
      !path.includes('/auth/refresh')
    ) {
      const refreshed = await ensureAccessRefreshed();
      if (refreshed) {
        const retry = await rawRequest<T>(path, { ...options, skipRefresh: true });
        return retry.data;
      }
    }
    throw error;
  }
}

export async function apiRequestWithMeta<T>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T[]; meta: PaginationMeta }> {
  try {
    const result = await rawRequest<T[]>(path, options);
    return { data: result.data, meta: (result.meta as PaginationMeta) ?? emptyMeta() };
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401 &&
      !options.skipRefresh &&
      refreshHandler &&
      !path.includes('/auth/refresh')
    ) {
      const refreshed = await ensureAccessRefreshed();
      if (refreshed) {
        const retry = await rawRequest<T[]>(path, { ...options, skipRefresh: true });
        return { data: retry.data, meta: (retry.meta as PaginationMeta) ?? emptyMeta() };
      }
    }
    throw error;
  }
}

function emptyMeta(): PaginationMeta {
  return { page: 1, pageSize: 0, total: 0, totalPages: 0, hasNext: false, hasPrevious: false };
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};
