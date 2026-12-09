const LIVE_ERROR_KEYS = {
  RATE_LIMITED: 'errors.liveRateLimited',
  LIVE_UNAVAILABLE: 'errors.liveUnavailable',
  UNAUTHORIZED: 'errors.socketAuthFailed',
  GONE: 'errors.expired',
  DUEL_EXPIRED: 'errors.expired',
  FORBIDDEN: 'errors.liveForbidden',
  NOT_FOUND: 'errors.liveNotFound',
  VALIDATION_ERROR: 'errors.liveInvalid',
  VALIDATION: 'errors.liveInvalid',
  CONFLICT: 'errors.liveConflict',
  ROUND_EXPIRED: 'errors.liveRoundExpired',
  ALREADY_ANSWERED: 'errors.liveAlreadyAnswered',
} as const;

export type LiveErrorKey = (typeof LIVE_ERROR_KEYS)[keyof typeof LIVE_ERROR_KEYS];

export function liveErrorKey(code: string | null): LiveErrorKey | 'errors.socketError' {
  if (code !== null && Object.hasOwn(LIVE_ERROR_KEYS, code)) {
    return LIVE_ERROR_KEYS[code as keyof typeof LIVE_ERROR_KEYS];
  }
  return 'errors.socketError';
}
