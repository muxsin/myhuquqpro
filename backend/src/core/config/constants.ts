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

export const LOG_SENSITIVE_FIELDS = [
  'password',
  'newPassword',
  'currentPassword',
  'code',
  'token',
  'accessToken',
  'refreshToken',
  'idToken',
  'secret',
] as const;

const LOG_BODY_PREFIXES = ['body', 'body.*', 'req.body', 'req.body.*'] as const;

const LOG_SENSITIVE_HEADERS = ['cookie', 'authorization', '["x-revalidate-secret"]'] as const;

export const LOG_REDACT_PATHS: readonly string[] = [
  ...LOG_SENSITIVE_HEADERS.flatMap((header) => [
    `req.headers.${header}`.replace('.[', '['),
    `headers.${header}`.replace('.[', '['),
  ]),
  'res.headers["set-cookie"]',
  'req.cookies',
  'cookies',
  ...LOG_BODY_PREFIXES.flatMap((prefix) =>
    LOG_SENSITIVE_FIELDS.map((field) => `${prefix}.${field}`),
  ),
  ...LOG_SENSITIVE_FIELDS.filter((field) => field !== 'code'),
];

export const LOG_ERROR_MAX_DEPTH = 5;

export const DB_POOL_MAX = 10;
export const DB_STATEMENT_TIMEOUT_MS = 5_000;
export const DB_PING_TIMEOUT_MS = 1_000;
export const DB_TX_MAX_RETRIES = 2;
export const DB_TX_RETRY_BACKOFF_MIN_MS = 20;
export const DB_TX_RETRY_BACKOFF_MAX_MS = 80;
export const DB_CONNECTION_TIMEOUT_MS = 2_000;
export const DB_IDLE_IN_TX_TIMEOUT_MS = 10_000;
