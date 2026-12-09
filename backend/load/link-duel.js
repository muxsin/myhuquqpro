/* global __VU */
import { loginBatch } from './lib/auth.js';
import { API_BASE_URL, BASE_URL, LOAD_USER_PASSWORD, LOGIN_SPREAD_SECONDS } from './lib/config.js';
import { linkDuelFlow } from './lib/flows.js';

const DUEL_PAIRS = 50;
const DUEL_USER_START = 201;

export const options = {
  setupTimeout: '5m',
  scenarios: {
    link_duel_pairs: {
      executor: 'per-vu-iterations',
      vus: DUEL_PAIRS,
      iterations: 1,
      maxDuration: '5m',
    },
  },
  thresholds: {
    http_req_failed: ['rate==0'],
    http_req_duration: ['p(95)<200'],
  },
};

export function setup() {
  return loginBatch(
    API_BASE_URL,
    BASE_URL,
    DUEL_USER_START,
    DUEL_PAIRS * 2,
    LOAD_USER_PASSWORD,
    LOGIN_SPREAD_SECONDS,
  );
}

export default function (sessions) {
  const pairIndex = (__VU - 1) % DUEL_PAIRS;
  const creatorSession = sessions[pairIndex * 2];
  const opponentSession = sessions[pairIndex * 2 + 1];
  linkDuelFlow(creatorSession, opponentSession);
}
