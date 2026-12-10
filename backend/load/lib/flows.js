import { check, sleep } from 'k6';
import http from 'k6/http';
import { authHeaders } from './auth.js';
import { API_BASE_URL, ARTICLE_SLUG, BASE_URL, SEARCH_QUERY, TOPIC_ID } from './config.js';

function answerForItem(item) {
  if (item && item.type === 'open') {
    return { text: 'test' };
  }
  return { selectedIndex: 0 };
}

function submitAttemptAnswers(session, attemptId, items, thinkMinSeconds = 0, thinkMaxSeconds = 0) {
  const headers = authHeaders(session, { 'Content-Type': 'application/json' });
  for (const item of items) {
    if (thinkMaxSeconds > 0) {
      const span = Math.max(0, thinkMaxSeconds - thinkMinSeconds);
      sleep(thinkMinSeconds + Math.random() * span);
    }
    const ansRes = http.post(
      `${API_BASE_URL}/api/attempts/${attemptId}/answers`,
      JSON.stringify({ position: item.position, answer: answerForItem(item) }),
      { headers },
    );
    check(ansRes, { 'answer saved 200': (r) => r.status === 200 });
  }
}

export function browseFlow() {
  const urls = [
    `${BASE_URL}/`,
    `${BASE_URL}/testlar`,
    `${BASE_URL}/maqolalar`,
    `${BASE_URL}/maqolalar/${ARTICLE_SLUG}`,
    `${API_BASE_URL}/api/topics`,
    `${API_BASE_URL}/api/leaderboard`,
    `${API_BASE_URL}/api/search?q=${encodeURIComponent(SEARCH_QUERY)}`,
  ];

  for (const url of urls) {
    const res = http.get(url);
    check(res, { [`GET ${url} 200`]: (r) => r.status === 200 });
  }
}

export function playPracticeFlow(
  session,
  { topicId = TOPIC_ID, thinkMinSeconds = 1, thinkMaxSeconds = 3 } = {},
) {
  const createRes = http.post(
    `${API_BASE_URL}/api/attempts`,
    JSON.stringify({ kind: 'practice', topicId }),
    { headers: authHeaders(session, { 'Content-Type': 'application/json' }) },
  );
  check(createRes, { 'practice create 201': (r) => r.status === 201 });
  if (createRes.status !== 201) {
    return;
  }

  const attempt = createRes.json();
  const items = Array.isArray(attempt.items) ? attempt.items : [];
  submitAttemptAnswers(session, attempt.id, items, thinkMinSeconds, thinkMaxSeconds);

  const finishRes = http.post(`${API_BASE_URL}/api/attempts/${attempt.id}/finish`, null, {
    headers: authHeaders(session),
  });
  check(finishRes, { 'practice finish 200': (r) => r.status === 200 });
}

export function playExamFlow(session, { thinkMinSeconds = 0, thinkMaxSeconds = 0 } = {}) {
  const createRes = http.post(`${API_BASE_URL}/api/attempts`, JSON.stringify({ kind: 'exam' }), {
    headers: authHeaders(session, { 'Content-Type': 'application/json' }),
  });
  check(createRes, {
    'exam create 201': (r) => r.status === 201,
    'exam has 45 items': (r) =>
      r.status === 201 && Array.isArray(r.json().items) && r.json().items.length === 45,
  });
  if (createRes.status !== 201) {
    return;
  }

  const attempt = createRes.json();
  const items = Array.isArray(attempt.items) ? attempt.items : [];
  submitAttemptAnswers(session, attempt.id, items, thinkMinSeconds, thinkMaxSeconds);

  const finishRes = http.post(`${API_BASE_URL}/api/attempts/${attempt.id}/finish`, null, {
    headers: authHeaders(session),
  });
  check(finishRes, { 'exam finish 200': (r) => r.status === 200 });
}

export function playDuelAttempt(
  session,
  attemptId,
  { thinkMinSeconds = 0, thinkMaxSeconds = 0 } = {},
) {
  const getRes = http.get(`${API_BASE_URL}/api/attempts/${attemptId}`, {
    headers: authHeaders(session),
  });
  check(getRes, { 'get duel attempt 200': (r) => r.status === 200 });
  if (getRes.status !== 200) {
    return;
  }

  const attempt = getRes.json();
  const items = Array.isArray(attempt.items) ? attempt.items : [];
  submitAttemptAnswers(session, attemptId, items, thinkMinSeconds, thinkMaxSeconds);

  const finishRes = http.post(`${API_BASE_URL}/api/attempts/${attemptId}/finish`, null, {
    headers: authHeaders(session),
  });
  check(finishRes, { 'duel finish 200': (r) => r.status === 200 });
}

export function linkDuelFlow(
  creatorSession,
  opponentSession,
  { thinkMinSeconds = 0, thinkMaxSeconds = 0 } = {},
) {
  const createRes = http.post(`${API_BASE_URL}/api/duels`, JSON.stringify({ mode: 'link' }), {
    headers: authHeaders(creatorSession, { 'Content-Type': 'application/json' }),
  });
  check(createRes, { 'create duel 201': (r) => r.status === 201 });
  if (createRes.status !== 201) {
    return;
  }

  const created = createRes.json();
  playDuelAttempt(creatorSession, created.attemptId, { thinkMinSeconds, thinkMaxSeconds });

  const viewRes = http.get(`${API_BASE_URL}/api/duels/${created.slug}`, {
    headers: authHeaders(opponentSession),
  });
  check(viewRes, { 'opponent view duel 200': (r) => r.status === 200 });

  const joinRes = http.post(`${API_BASE_URL}/api/duels/${created.slug}/join`, null, {
    headers: authHeaders(opponentSession),
  });
  check(joinRes, { 'opponent join 200': (r) => r.status === 200 });
  if (joinRes.status !== 200) {
    return;
  }

  const joined = joinRes.json();
  playDuelAttempt(opponentSession, joined.attemptId, { thinkMinSeconds, thinkMaxSeconds });

  const settledRes = http.get(`${API_BASE_URL}/api/duels/${created.slug}`, {
    headers: authHeaders(creatorSession),
  });
  check(settledRes, {
    'creator sees finished duel': (r) => r.status === 200 && r.json().status === 'finished',
  });
}
