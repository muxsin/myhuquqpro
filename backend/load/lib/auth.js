import { check, sleep } from 'k6';
import http from 'k6/http';
import { BASE_URL, loadUserEmail } from './config.js';

function extractCookieHeader(res) {
  const pairs = [];
  if (res.cookies) {
    for (const [name, items] of Object.entries(res.cookies)) {
      if (Array.isArray(items) && items.length > 0 && items[0] && items[0].value !== undefined) {
        pairs.push(`${name}=${items[0].value}`);
      }
    }
  }
  if (pairs.length > 0) {
    return pairs.join('; ');
  }

  const rawHeader = res.headers && (res.headers['Set-Cookie'] ?? res.headers['set-cookie']);
  if (rawHeader === undefined) {
    return '';
  }
  const headerEntries = Array.isArray(rawHeader)
    ? rawHeader
    : String(rawHeader).split(/,\s*(?=[A-Za-z0-9_.-]+=)/);
  for (const entry of headerEntries) {
    const pair = entry.split(';')[0].trim();
    if (pair.includes('=')) {
      pairs.push(pair);
    }
  }
  return pairs.join('; ');
}

export function loginUser(apiBaseUrl, baseUrl, email, password) {
  const res = http.post(`${apiBaseUrl}/api/auth/login`, JSON.stringify({ email, password }), {
    headers: {
      'Content-Type': 'application/json',
      Origin: baseUrl,
    },
  });
  check(res, { 'login 200': (r) => r.status === 200 });
  return {
    email,
    cookieHeader: res.status === 200 ? extractCookieHeader(res) : '',
  };
}

export function loginBatch(apiBaseUrl, baseUrl, startIndex, count, password, spreadSeconds) {
  const sessions = [];
  if (count <= 0) {
    return sessions;
  }
  const delaySeconds = spreadSeconds > 0 && count > 1 ? spreadSeconds / count : 0;
  for (let i = 0; i < count; i += 1) {
    const email = loadUserEmail(startIndex + i);
    sessions.push(loginUser(apiBaseUrl, baseUrl, email, password));
    if (delaySeconds > 0 && i < count - 1) {
      sleep(delaySeconds);
    }
  }
  return sessions;
}

export function authHeaders(session, extra = {}) {
  return {
    Origin: BASE_URL,
    ...(session && session.cookieHeader ? { Cookie: session.cookieHeader } : {}),
    ...extra,
  };
}
