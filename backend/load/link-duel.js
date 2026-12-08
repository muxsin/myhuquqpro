/* global __ENV, __VU */
import { check } from 'k6';
import http from 'k6/http';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
const DEFAULT_PASSWORD = __ENV.LOAD_USER_PASSWORD || 'LoadTestPass123!';

export const options = {
  scenarios: {
    link_duel_pairs: {
      executor: 'per-vu-iterations',
      vus: 50,
      iterations: 1,
      maxDuration: '5m',
    },
  },
  thresholds: {
    http_req_failed: ['rate==0'],
    http_req_duration: ['p(95)<200'],
  },
};

function loginUser(email, password) {
  const jar = new http.CookieJar();
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email, password }), {
    headers: { 'Content-Type': 'application/json' },
    jar,
  });
  check(res, { 'login 200': (r) => r.status === 200 });
  return jar;
}

function playDuelAttempt(jar, attemptId) {
  const getRes = http.get(`${BASE_URL}/api/attempts/${attemptId}`, { jar });
  check(getRes, { 'get attempt 200': (r) => r.status === 200 });
  const attempt = getRes.json();

  for (const item of attempt.items) {
    const ansRes = http.post(
      `${BASE_URL}/api/attempts/${attemptId}/answers`,
      JSON.stringify({ position: item.position, answer: { selectedIndex: 0 } }),
      { headers: { 'Content-Type': 'application/json' }, jar },
    );
    check(ansRes, { 'answer saved 200': (r) => r.status === 200 });
  }

  const finishRes = http.post(`${BASE_URL}/api/attempts/${attemptId}/finish`, null, { jar });
  check(finishRes, { 'finish attempt 200': (r) => r.status === 200 });
}

export default function () {
  const pairIndex = __VU;
  const creatorEmail = __ENV.CREATOR_EMAIL || `load-duel-p1-${pairIndex}@example.uz`;
  const opponentEmail = __ENV.OPPONENT_EMAIL || `load-duel-p2-${pairIndex}@example.uz`;

  const creatorJar = loginUser(creatorEmail, DEFAULT_PASSWORD);
  const opponentJar = loginUser(opponentEmail, DEFAULT_PASSWORD);

  const createRes = http.post(`${BASE_URL}/api/duels`, JSON.stringify({ mode: 'link' }), {
    headers: { 'Content-Type': 'application/json' },
    jar: creatorJar,
  });
  check(createRes, { 'create duel 201': (r) => r.status === 201 });
  const created = createRes.json();

  playDuelAttempt(creatorJar, created.attemptId);

  const viewRes = http.get(`${BASE_URL}/api/duels/${created.slug}`, { jar: opponentJar });
  check(viewRes, { 'opponent view duel 200': (r) => r.status === 200 });

  const joinRes = http.post(`${BASE_URL}/api/duels/${created.slug}/join`, null, {
    jar: opponentJar,
  });
  check(joinRes, { 'opponent join 200': (r) => r.status === 200 });
  const joined = joinRes.json();

  playDuelAttempt(opponentJar, joined.attemptId);

  const settledRes = http.get(`${BASE_URL}/api/duels/${created.slug}`, { jar: creatorJar });
  check(settledRes, {
    'creator sees finished duel': (r) => r.status === 200 && r.json().status === 'finished',
  });
}
