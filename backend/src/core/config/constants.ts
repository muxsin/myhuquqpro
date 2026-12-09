export const API_PREFIX = '/api';

export const JSON_BODY_LIMIT = '100kb';

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_STORE_TIMEOUT_MS = 300;
export const RATE_LIMIT_KEY_PREFIX = 'mhp:rl:';
export const CACHE_OP_TIMEOUT_MS = 300;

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
  'passwordHash',
  'smtpPassword',
  'code',
  'token',
  'accessToken',
  'refreshToken',
  'resetToken',
  'idToken',
  'secret',
] as const;

const LOG_BODY_PREFIXES = ['body', 'body.*', 'req.body', 'req.body.*'] as const;

const LOG_SENSITIVE_HEADERS = [
  'cookie',
  'authorization',
  'referer',
  '["x-revalidate-secret"]',
] as const;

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

export const ACCESS_COOKIE_NAME = 'mhp_access';
export const REFRESH_COOKIE_NAME = 'mhp_refresh';
export const ACCESS_COOKIE_PATH = '/';
export const REFRESH_COOKIE_PATH = '/api/auth';

export const ACCESS_TOKEN_TTL_MINUTES_DEFAULT = 15;
export const REFRESH_TOKEN_TTL_DAYS_DEFAULT = 30;
export const PASSWORD_RESET_TTL_MINUTES = 30;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const OPAQUE_TOKEN_BYTES = 32;

export const JWT_ALGORITHM = 'HS256';
export const JWT_SECRET_MIN_LENGTH = 32;
export const DEV_JWT_ACCESS_SECRET = 'dev-only-jwt-access-secret-not-for-production';

export const GOOGLE_ISSUERS: readonly string[] = [
  'accounts.google.com',
  'https://accounts.google.com',
];

export const APP_LOCALES = ['uz', 'ru', 'en'] as const;
export type AppLocale = (typeof APP_LOCALES)[number];
export const DEFAULT_LOCALE: AppLocale = 'uz';
export const DEFAULT_APP_URL = 'http://localhost:3000';

export const LOGIN_FAILURE_LIMIT = 10;
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;
export const PASSWORD_RESET_EMAIL_LIMIT = 3;
export const PASSWORD_RESET_EMAIL_WINDOW_MS = 60 * 60_000;
export const AUTH_ROUTE_RATE_LIMIT_MAX = 20;
export const AUTH_ROUTE_RATE_LIMIT_WINDOW_MS = 15 * 60_000;

export const SMTP_DEFAULT_PORT = 587;
export const SMTP_CONNECTION_TIMEOUT_MS = 5_000;
export const SMTP_SOCKET_TIMEOUT_MS = 10_000;
export const DEFAULT_MAIL_FROM = 'no-reply@myhuquqpro.uz';

export const SEEDED_ADMIN_EMAIL = 'jnbek93@gmail.com';

export const DEMO_SIZE = 25;
export const PRACTICE_SIZE = 25;
export const NOTEBOOK_SIZE = 25;
export const TIMER_CHOICES = [0, 15, 30, 45, 90] as const;
export type TimerChoice = (typeof TIMER_CHOICES)[number];
export const DEFAULT_TIMER_MINUTES = 30;
export const ATTEMPT_DEADLINE_GRACE_SECONDS = 10;

export const REWARD_PER_NEW = 10;
export const REWARD_BONUS = 20;
export const REWARD_BONUS_MIN_PERCENT = 80;
export const REWARD_BONUS_MIN_NEW = 5;

export const GUEST_COOKIE_NAME = 'mhp_guest';
export const GUEST_COOKIE_PATH = '/api';
export const GUEST_COOKIE_TTL_DAYS = 30;

export const ATTEMPT_CREATE_RATE_LIMIT = 20;
export const ATTEMPT_ANSWER_RATE_LIMIT = 60;

export const LEADERBOARD_TOP_LIMIT = 10;
export const LEADERBOARD_TOP_CACHE_KEY = 'mhp:progress:leaderboard:top10';
export const LEADERBOARD_CACHE_TTL_SECONDS = 30;
export const TOPICS_CACHE_KEY = 'mhp:topics:list';
export const TOPICS_CACHE_TTL_SECONDS = 3_600;
export const RESULTS_PAGE_SIZE = 20;
export const NOTEBOOK_PAGE_SIZE_DEFAULT = 50;
export const NOTEBOOK_PAGE_SIZE_MAX = 50;

export const BEST_SCORE_KINDS = ['demo', 'practice', 'exam', 'course_s2', 'course_s3'] as const;
export type BestScoreKind = (typeof BEST_SCORE_KINDS)[number];

export const EXAM_Y1 = 32;
export const EXAM_Y2_SETS = 1;
export const EXAM_OPEN = 10;
export const EXAM_MINUTES = 90;
export const EXAM_POOL_CACHE_PREFIX = 'mhp:exams:pool:';
export const EXAM_POOL_CACHE_TTL_SECONDS = 3_600;
export const EXAM_POOL_PARTS = ['y1', 'y2', 'open'] as const;
export type ExamPoolPart = (typeof EXAM_POOL_PARTS)[number];

export const COURSE_S2_QUESTION_COUNT = 15;
export const COURSE_S2_PASS_PERCENT = 80;
export const COURSE_S3_QUESTION_COUNT = 20;
export const COURSE_S3_MINUTES = 12;
export const COURSE_S3_PASS_PERCENT = 90;
export const CERTIFICATE_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CERTIFICATE_CODE_RE = /^MHP-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;
export const CERTIFICATE_VERIFY_RATE_LIMIT = 30;
export const LECTURES_CACHE_PREFIX = 'mhp:course:lectures:';
export const LECTURES_CACHE_TTL_SECONDS = 3_600;

export const MS_PER_DAY = 86_400_000;

export const PRO_COIN_PRICE = 5_000;
export const PRO_COIN_DAYS = 30;
export const PRO_CODE_DEFAULT_DAYS = 30;
export const PRO_CODE_DEFAULT_MAX_USES = 1;
export const PRO_CODE_MAX_DAYS = 3_650;
export const PRO_CODE_MAX_USES = 10_000;
export const PRO_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const PRO_CODE_GROUP_LENGTH = 4;
export const PRO_CODE_GROUPS = 3;
export const PRO_CODE_HINT_LENGTH = 4;
export const PRO_REDEEM_RATE_LIMIT = 5;
export const PRO_REDEEM_RATE_WINDOW_MS = 15 * 60_000;
export const PRO_BUY_RATE_LIMIT = 10;

export const SHOP_CACHE_KEY = 'mhp:shop:list';
export const SHOP_CACHE_TTL_SECONDS = 3_600;

export const REVALIDATE_TIMEOUT_MS = 2_000;
export const REVALIDATE_MAX_RETRIES = 1;
export const REVALIDATE_RETRY_DELAY_MS = 200;
export const REVALIDATE_SECRET_HEADER = 'x-revalidate-secret';
export const REVALIDATE_SECRET_MIN_LENGTH = 16;

export const CONTENT_CACHE_TTL_SECONDS = 600;
export const VIDEOS_CACHE_KEY = 'mhp:videos:all';
export const LECTURES_ALL_CACHE_KEY = 'mhp:lectures:all';
export const CHEATSHEET_CACHE_KEY = 'mhp:cheatsheet:all';
export const LAWS_CACHE_KEY = 'mhp:laws:all';
export const LEGAL_ENGLISH_CACHE_KEY = 'mhp:legal-english:all';
export const CONSULTING_CACHE_KEY = 'mhp:consulting:all';
export const CONTENT_LIST_SIZE_MAX = 50;

export const LEGAL_EN_QUESTION_COUNT = 15;
export const LEGAL_EN_TOPIC_ID = 'xalqaro';
export const LEGAL_EN_QUESTION_PREFIX = 'le_';

export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export const SEARCH_RATE_LIMIT = 30;
export const SEARCH_CACHE_PREFIX = 'mhp:search:';
export const SEARCH_CACHE_TTL_SECONDS = 60;
export const SEARCH_QUERY_MIN = 2;
export const SEARCH_QUERY_MAX = 100;
export const SEARCH_LIMITS = {
  questions: 5,
  cheatsheet: 4,
  laws: 4,
  articles: 3,
  terms: 4,
} as const;

export const TICKER_CACHE_KEY = 'mhp:site:ticker';
export const TICKER_CACHE_TTL_SECONDS = 300;

export const LANDING_CACHE_PREFIX = 'mhp:site:landing:';
export const LANDING_LIST_CACHE_KEY = 'mhp:site:landing:list';
export const LANDING_CACHE_TTL_SECONDS = 3_600;
export const LANDING_SLUG_MAX = 80;
export const LANDING_SLUG_RE = /^[a-z0-9-]+$/;
