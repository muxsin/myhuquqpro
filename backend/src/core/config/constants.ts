export const API_PREFIX = '/api';

export const JSON_BODY_LIMIT = '100kb';

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_STORE_TIMEOUT_MS = 300;
export const RATE_LIMIT_KEY_PREFIX = 'mhp:rl:';

export const REDIS_CONNECT_TIMEOUT_MS = 2_000;
export const REDIS_RETRY_BASE_MS = 500;
export const REDIS_RETRY_MAX_MS = 10_000;
export const HEALTH_PING_TIMEOUT_MS = 300;

export const SHUTDOWN_TIMEOUT_MS = 10_000;

export const REQUEST_ID_HEADER = 'x-request-id';

export const LOG_REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-revalidate-secret"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.idToken',
  '*.code',
  '*.secret',
  '*.cookie',
  '*.cookies',
] as const;
