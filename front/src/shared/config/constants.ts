export const SITE_NAME = 'MyHuquqPro';
export const DEFAULT_SITE_URL = 'https://myhuquqpro.uz';
export const API_BASE_URL = process.env['NEXT_PUBLIC_API_URL'] ?? '/api';
export const SOCKET_URL = process.env['NEXT_PUBLIC_SOCKET_URL'] ?? '';
export const DEFAULT_PAGE_SIZE = 20;
export const SEARCH_DEBOUNCE_MS = 500;

export const COURSE_S2_QUESTION_COUNT = 15;
export const COURSE_S2_PASS_PERCENT = 80;
export const COURSE_S3_QUESTION_COUNT = 20;
export const COURSE_S3_MINUTES = 12;
export const COURSE_S3_PASS_PERCENT = 90;
export const CERTIFICATE_CODE_RE = /^MHP-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;

export const PRO_COIN_PRICE = 5_000;
export const PRO_COIN_DAYS = 30;
export const SHOP_REVALIDATE_SECONDS = 3_600;
export const SHOP_CACHE_TAG = 'shop';
export const TICKER_REVALIDATE_SECONDS = 300;
export const TICKER_CACHE_TAG = 'ticker';
export const LEADERBOARD_REVALIDATE_SECONDS = 30;
export const LEADERBOARD_CACHE_TAG = 'leaderboard';
export const TOPICS_REVALIDATE_SECONDS = 300;
export const TOPICS_CACHE_TAG = 'topics';

export const MEDIA_REVALIDATE_SECONDS = 3_600;
export const VIDEOS_CACHE_TAG = 'videos';
export const LECTURES_CACHE_TAG = 'lectures';
export const CHEATSHEET_CACHE_TAG = 'cheatsheet';
export const LAWS_CACHE_TAG = 'laws';
export const LEGAL_ENGLISH_CACHE_TAG = 'legal-english';
export const CONSULTING_CACHE_TAG = 'consulting';
export const LEX_UZ_URL = 'https://lex.uz';
export const AUDIO_SPEECH_RATES = [0.9, 1.0, 1.2, 1.4] as const;
export type AudioSpeechRate = (typeof AUDIO_SPEECH_RATES)[number];
export const LEGAL_EN_SPEECH_RATE = 0.92;
export const LEGAL_EN_QUESTION_COUNT = 15;
export const AUDIO_CHANNEL_SHOP_ITEM_ID = 'sp15';

export const DUEL_QUESTION_COUNT = 25;
export const WEAK_TOPIC_PERCENT = 70;
export const WEAK_TOPIC_LIMIT = 3;
export const MATERIAL_SHOP_CATEGORIES = ['Test bazasi', 'Kitob'] as const;

export const DUEL_OPTIONS_COUNT = 4;
export const DUEL_LINK_TTL_DAYS = 7;
export const DUEL_LIVE_SECONDS_PER_QUESTION = 30;
export const DUEL_LIVE_WAITING_TTL_MINUTES = 15;
export const DUEL_LIVE_RECONNECT_WINDOW_SECONDS = 30;
export const DUEL_NAME_MAX_LENGTH = 60;
export const DUEL_PAGE_SIZE_DEFAULT = 10;
export const DUEL_SLUG_RE = /^[A-Za-z0-9_-]{4,32}$/;
