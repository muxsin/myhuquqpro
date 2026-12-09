import { MS_PER_DAY } from './constants.js';

export const DUEL_QUESTION_COUNT = 25;
export const DUEL_LINK_TTL_DAYS = 7;
export const DUEL_LINK_TTL_MS = DUEL_LINK_TTL_DAYS * MS_PER_DAY;
export const DUEL_LINK_SECONDS_PER_QUESTION = 0;

export const DUEL_SLUG_LENGTH = 10;
export const DUEL_SLUG_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const DUEL_SLUG_RE = /^[A-Za-z0-9_-]{4,32}$/;

export const DUEL_NAME_MAX_LENGTH = 60;

export const DUEL_CREATE_RATE_LIMIT = 10;
export const DUEL_CREATE_RATE_WINDOW_MS = 60 * 60_000;

export const DUEL_PAGE_SIZE_DEFAULT = 10;
export const DUEL_PAGE_SIZE_MAX = 50;

export const DUEL_LIVE_SECONDS_PER_QUESTION = 30;
export const DUEL_LIVE_WAITING_TTL_MS = 15 * 60_000;
export const DUEL_LIVE_COUNTDOWN_MS = 3_000;
export const DUEL_LIVE_NEXT_QUESTION_DELAY_MS = 1_000;
export const DUEL_LIVE_RECONNECT_WINDOW_MS = 30_000;
export const DUEL_LIVE_STATE_TTL_SECONDS = 3_600;
export const DUEL_LIVE_STATE_KEY_PREFIX = 'mhp:duel:';
export const DUEL_LIVE_USER_KEY_PREFIX = 'mhp:duel:user:';
export const DUEL_LIVE_TIMER_RETRY_DELAY_MS = 1_000;
export const DUEL_LIVE_TIMER_RETRY_MAX_DELAY_MS = 30_000;
export const DUEL_LIVE_TIMER_RETRY_MAX_ATTEMPTS = 10;

export const SOCKET_IO_PATH = '/socket.io';
export const SOCKET_MAX_HTTP_BUFFER_SIZE = 4096;
export const SOCKET_PING_INTERVAL_MS = 25_000;
export const SOCKET_PING_TIMEOUT_MS = 20_000;
export const SOCKET_HANDSHAKE_RATE_LIMIT = 20;
export const SOCKET_HANDSHAKE_RATE_WINDOW_MS = 60_000;
export const SOCKET_MAX_PER_USER = 3;
export const SOCKET_MAX_TIMER_DELAY_MS = 2_147_483_647;
export const SOCKET_EVENT_RATE_LIMIT = 10;
export const SOCKET_EVENT_RATE_WINDOW_MS = 1_000;
export const SOCKET_RATE_VIOLATION_MAX = 3;
export const SOCKET_RATE_VIOLATION_WINDOW_MS = 60_000;
