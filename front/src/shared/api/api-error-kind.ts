import { ApiError } from './http-client';

export type ApiErrorKind =
  'network' | 'unauthorized' | 'forbidden' | 'conflict' | 'validation' | 'rateLimited' | 'generic';

export function getApiErrorKind(error: unknown): ApiErrorKind {
  if (!(error instanceof ApiError)) {
    return 'generic';
  }
  if (error.status === 0 || error.code === 'NETWORK_ERROR') return 'network';
  if (error.status === 401) return 'unauthorized';
  if (error.status === 403) return 'forbidden';
  if (error.status === 409) return 'conflict';
  if (error.status === 422) return 'validation';
  if (error.status === 429) return 'rateLimited';
  return 'generic';
}
