import type { z } from 'zod';
import type { AppLocale } from '@/shared/i18n';
import { ApiError, parseApiErrorBody } from './http-client';

const DEFAULT_INTERNAL_API_URL = 'http://127.0.0.1:4000/api';

function resolveInternalUrl(path: string): string {
  const baseUrl = process.env['API_INTERNAL_URL'] ?? DEFAULT_INTERNAL_API_URL;
  const trimmedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${trimmedBase}${normalizedPath}`;
}

export type ServerFetchOptions<TResponse = unknown> = {
  revalidate?: number | false | undefined;
  tags?: string[] | undefined;
  cache?: RequestCache | undefined;
  locale?: AppLocale | undefined;
  headers?: HeadersInit | undefined;
  schema?: z.ZodType<TResponse> | undefined;
  signal?: AbortSignal | undefined;
};

export async function serverFetch<TResponse = unknown>(
  path: string,
  options: ServerFetchOptions<TResponse> = {},
): Promise<TResponse> {
  const { revalidate, tags, cache, locale = 'uz', headers, schema, signal } = options;

  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  requestHeaders.set('Accept-Language', locale);

  const nextOptions =
    revalidate !== undefined || tags !== undefined
      ? {
          ...(revalidate !== undefined ? { revalidate } : {}),
          ...(tags !== undefined ? { tags } : {}),
        }
      : undefined;

  let response: Response;
  try {
    response = await fetch(resolveInternalUrl(path), {
      method: 'GET',
      headers: requestHeaders,
      ...(cache !== undefined ? { cache } : {}),
      ...(nextOptions !== undefined ? { next: nextOptions } : {}),
      ...(signal !== undefined ? { signal } : {}),
    });
  } catch (error) {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : 'Network error',
    });
  }

  const text = await response.text();
  let rawData: unknown;
  if (text) {
    try {
      rawData = JSON.parse(text) as unknown;
    } catch {
      rawData = undefined;
    }
  }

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
