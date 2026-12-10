/* global __ITER, __VU */
import { sleep } from 'k6';
import { loginBatch } from './lib/auth.js';
import { API_BASE_URL, BASE_URL, LOAD_USER_PASSWORD, LOGIN_SPREAD_SECONDS } from './lib/config.js';
import { browseFlow, linkDuelFlow, playExamFlow, playPracticeFlow } from './lib/flows.js';

const PEAK_VUS = 1000;
const EXAM_VUS = 50;
const DUEL_VUS = 50;
const PRACTICE_VUS = 300;

const PRO_USER_START = 1;
const PRO_POOL_SIZE = 100;

const STANDARD_USER_START = 101;
const DUEL_PAIR_POOL_SIZE = 200;
const DUEL_POOL_USERS = DUEL_PAIR_POOL_SIZE * 2;
const PRACTICE_POOL_SIZE = 500;
const STANDARD_POOL_SIZE = DUEL_POOL_USERS + PRACTICE_POOL_SIZE;
const TOTAL_LOGINS = PRO_POOL_SIZE + STANDARD_POOL_SIZE;

const PACED_ANSWER_THINK = { thinkMinSeconds: 1.1, thinkMaxSeconds: 1.5 };

export const options = {
  setupTimeout: '6m',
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
      ? Math.max(1, Math.round((LOGIN_SPREAD_SECONDS * PRO_POOL_SIZE) / TOTAL_LOGINS))
      : 0;
  const standardSpread =
    LOGIN_SPREAD_SECONDS > 0 ? Math.max(1, LOGIN_SPREAD_SECONDS - proSpread) : 0;

  const proSessions = loginBatch(
    API_BASE_URL,
    BASE_URL,
    PRO_USER_START,
    PRO_POOL_SIZE,
    LOAD_USER_PASSWORD,
    proSpread,
  );
  const standardSessions = loginBatch(
    API_BASE_URL,
    BASE_URL,
    STANDARD_USER_START,
    STANDARD_POOL_SIZE,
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
    const proIndex = (groupIndex + __ITER * EXAM_VUS) % PRO_POOL_SIZE;
    playExamFlow(data.proSessions[proIndex], PACED_ANSWER_THINK);
    return;
  }

  if (bucket === 1) {
    const pairIndex = (groupIndex + __ITER * DUEL_VUS) % DUEL_PAIR_POOL_SIZE;
    const creator = data.standardSessions[pairIndex * 2];
    const opponent = data.standardSessions[pairIndex * 2 + 1];
    linkDuelFlow(creator, opponent, PACED_ANSWER_THINK);
    return;
  }

  if (bucket <= 7) {
    const practiceSlot = groupIndex * 6 + (bucket - 2);
    const practiceIndex = (practiceSlot + __ITER * PRACTICE_VUS) % PRACTICE_POOL_SIZE;
    const session = data.standardSessions[DUEL_POOL_USERS + practiceIndex];
    playPracticeFlow(session);
    return;
  }

  browseFlow();
  sleep(1);
}
