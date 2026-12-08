export const SITE_NAME = 'MyHuquqPro';
export const DEFAULT_SITE_URL = 'https://myhuquqpro.uz';
export const API_BASE_URL = process.env['NEXT_PUBLIC_API_URL'] ?? '/api';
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
