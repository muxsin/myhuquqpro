/* global __ENV */

export const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
export const API_BASE_URL = (__ENV.API_BASE_URL || BASE_URL).replace(/\/+$/, '');
export const LOAD_USER_PASSWORD = __ENV.LOAD_USER_PASSWORD || 'LoadTestPass123!';

const rawSpread = __ENV.LOGIN_SPREAD_SECONDS;
export const LOGIN_SPREAD_SECONDS =
  rawSpread !== undefined && rawSpread !== '' && Number.isFinite(Number(rawSpread))
    ? Math.max(0, Number(rawSpread))
    : 120;

export const TOPIC_ID = __ENV.TOPIC_ID || 'konstitutsiya';
export const ARTICLE_SLUG =
  __ENV.ARTICLE_SLUG || 'huquqshunoslik-milliy-sertifikatiga-tayyorlanish-boyicha-amaliy-reja';
export const SEARCH_QUERY = __ENV.SEARCH_QUERY || 'mehnat';

export function loadUserEmail(index) {
  return `load-user-${String(index).padStart(4, '0')}@example.uz`;
}
