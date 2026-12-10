import type { z } from 'zod';
import { API_BASE_URL } from '@/shared/config';
import { LOCALES, type AppLocale } from '@/shared/i18n';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(params: { status: number; code: string; message: string; details?: unknown }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
  }
}

export function parseApiErrorBody(status: number, statusText: string, rawBody: unknown): ApiError {
  if (typeof rawBody === 'object' && rawBody !== null && 'error' in rawBody) {
    const err = (rawBody as { error?: unknown }).error;
    if (
      typeof err === 'object' &&
      err !== null &&
      typeof (err as { code?: unknown }).code === 'string' &&
      (err as { code: string }).code.length > 0 &&
      typeof (err as { message?: unknown }).message === 'string'
    ) {
      const typedErr = err as { code: string; message: string; details?: unknown };
      return new ApiError({
        status,
        code: typedErr.code,
        message: typedErr.message,
        details: typedErr.details,
      });
    }
  }

  return new ApiError({
    status,
    code: `HTTP_${status}`,
    message: statusText || 'Request failed',
  });
}

function resolveBrowserLocale(): AppLocale {
  if (typeof document !== 'undefined') {
    const htmlLang = document.documentElement.lang;
    if ((LOCALES as readonly string[]).includes(htmlLang)) {
      return htmlLang as AppLocale;
    }
  }
  return 'uz';
}

function buildUrl(baseUrl: string, path: string): string {
  const trimmedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${trimmedBase}${normalizedPath}`;
}

function shouldSkipRefresh(path: string, skipAuthRefresh: boolean): boolean {
  if (skipAuthRefresh) {
    return true;
  }
  const cleanPath = (path.split('?')[0] ?? path).replace(/\/+$/, '');
  return (
    cleanPath === '/auth/refresh' ||
    cleanPath === '/auth/login' ||
    cleanPath === '/auth/register' ||
    cleanPath === '/auth/google'
  );
}

async function readJsonSafe(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }
  try {
    const text = await response.text();
    if (!text) {
      return undefined;
    }
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

let refreshInFlight: Promise<boolean> | null = null;

export async function refreshAuthSession(
  baseUrl: string = API_BASE_URL,
  locale: AppLocale = resolveBrowserLocale(),
): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(buildUrl(baseUrl, '/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'Accept-Language': locale,
          },
        });
        await res.arrayBuffer().catch(() => undefined);
        return res.ok;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

export function resetAuthRefreshState(): void {
  refreshInFlight = null;
}

export type RequestOptions<TResponse = unknown> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | undefined;
  body?: unknown;
  headers?: HeadersInit | undefined;
  signal?: AbortSignal | undefined;
  locale?: AppLocale | undefined;
  schema?: z.ZodType<TResponse> | undefined;
  skipAuthRefresh?: boolean | undefined;
  baseUrl?: string | undefined;
};

export async function apiRequest<TResponse = unknown>(
  path: string,
  options: RequestOptions<TResponse> = {},
): Promise<TResponse> {
  const {
    method = 'GET',
    body,
    headers,
    signal,
    locale = resolveBrowserLocale(),
    schema,
    skipAuthRefresh = false,
    baseUrl = API_BASE_URL,
  } = options;

  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  requestHeaders.set('Accept-Language', locale);

  let serializedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    serializedBody = body;
  } else if (body !== undefined) {
    if (!requestHeaders.has('Content-Type')) {
      requestHeaders.set('Content-Type', 'application/json');
    }
    serializedBody = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(baseUrl, path), {
      method,
      credentials: 'include',
      headers: requestHeaders,
      ...(serializedBody !== undefined ? { body: serializedBody } : {}),
      ...(signal !== undefined ? { signal } : {}),
    });
  } catch (error) {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : 'Network error',
    });
  }

  if (response.status === 401 && !shouldSkipRefresh(path, skipAuthRefresh)) {
    const refreshed = await refreshAuthSession(baseUrl, locale);
    if (refreshed) {
      await response.arrayBuffer().catch(() => undefined);
      return apiRequest<TResponse>(path, {
        ...options,
        skipAuthRefresh: true,
      });
    }
  }

  const rawData = await readJsonSafe(response);

  if (!response.ok) {
    throw parseApiErrorBody(response.status, response.statusText, rawData);
  }

  if (schema) {
    const parsed = schema.safeParse(rawData);
    if (!parsed.success) {
      throw new ApiError({
        status: 502,
        code: 'INVALID_RESPONSE',
        message: 'Response validation failed',
        details: parsed.error.flatten(),
      });
    }
    return parsed.data;
  }

  return rawData as TResponse;
}

export const httpClient = {
  request: apiRequest,
  get: <TResponse = unknown>(
    path: string,
    options?: Omit<RequestOptions<TResponse>, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'GET' }),
  post: <TResponse = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions<TResponse>, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'POST', body }),
  put: <TResponse = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions<TResponse>, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'PUT', body }),
  patch: <TResponse = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions<TResponse>, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'PATCH', body }),
  delete: <TResponse = unknown>(
    path: string,
    options?: Omit<RequestOptions<TResponse>, 'method'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'DELETE' }),
};
