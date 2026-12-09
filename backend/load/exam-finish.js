/* global __VU */
import { loginBatch } from './lib/auth.js';
import { API_BASE_URL, BASE_URL, LOAD_USER_PASSWORD, LOGIN_SPREAD_SECONDS } from './lib/config.js';
import { playExamFlow } from './lib/flows.js';

const EXAM_VUS = 50;
const PRO_USER_START = 1;

export const options = {
  setupTimeout: '5m',
  scenarios: {
    exam_finish: {
      executor: 'per-vu-iterations',
      vus: EXAM_VUS,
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
    PRO_USER_START,
    EXAM_VUS,
    LOAD_USER_PASSWORD,
    LOGIN_SPREAD_SECONDS,
  );
}

export default function (sessions) {
  const session = sessions[(__VU - 1) % sessions.length];
  playExamFlow(session);
}
