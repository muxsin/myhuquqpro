/* global __VU */
import { sleep } from 'k6';
import { loginBatch } from './lib/auth.js';
import { API_BASE_URL, BASE_URL, LOAD_USER_PASSWORD, LOGIN_SPREAD_SECONDS } from './lib/config.js';
import { browseFlow, linkDuelFlow, playExamFlow, playPracticeFlow } from './lib/flows.js';

const PEAK_VUS = 1000;
const EXAM_VUS = 50;
const DUEL_PAIRS = 50;
const DUEL_USERS = DUEL_PAIRS * 2;
const PRACTICE_VUS = 300;
const PRO_USER_START = 1;
const STANDARD_USER_START = 101;
const STANDARD_USERS = DUEL_USERS + PRACTICE_VUS;
const TOTAL_LOGINS = EXAM_VUS + STANDARD_USERS;

export const options = {
  setupTimeout: '5m',
  scenarios: {
    peak_1000: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '60s', target: PEAK_VUS },
        { duration: '5m', target: PEAK_VUS },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '60s',
      gracefulStop: '60s',
    },
  },
  thresholds: {
    http_req_failed: ['rate==0'],
    http_req_duration: ['p(95)<500'],
  },
};

export function setup() {
  const proSpread =
    LOGIN_SPREAD_SECONDS > 0
      ? Math.max(1, Math.round((LOGIN_SPREAD_SECONDS * EXAM_VUS) / TOTAL_LOGINS))
      : 0;
  const standardSpread =
    LOGIN_SPREAD_SECONDS > 0 ? Math.max(1, LOGIN_SPREAD_SECONDS - proSpread) : 0;

  const proSessions = loginBatch(
    API_BASE_URL,
    BASE_URL,
    PRO_USER_START,
    EXAM_VUS,
    LOAD_USER_PASSWORD,
    proSpread,
  );
  const standardSessions = loginBatch(
    API_BASE_URL,
    BASE_URL,
    STANDARD_USER_START,
    STANDARD_USERS,
    LOAD_USER_PASSWORD,
    standardSpread,
  );

  return { proSessions, standardSessions };
}

export default function (data) {
  const slot = __VU - 1;
  const bucket = slot % 20;
  const groupIndex = Math.floor(slot / 20);

  if (bucket === 0) {
    const proSession = data.proSessions[groupIndex % data.proSessions.length];
    playExamFlow(proSession);
    return;
  }

  if (bucket === 1) {
    const pairIndex = groupIndex % DUEL_PAIRS;
    const creator = data.standardSessions[pairIndex * 2];
    const opponent = data.standardSessions[pairIndex * 2 + 1];
    linkDuelFlow(creator, opponent);
    return;
  }

  if (bucket <= 7) {
    const practiceIndex = (groupIndex * 6 + (bucket - 2)) % PRACTICE_VUS;
    const session = data.standardSessions[DUEL_USERS + practiceIndex];
    playPracticeFlow(session);
    return;
  }

  browseFlow();
  sleep(1);
}
