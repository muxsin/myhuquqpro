import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  ACCESS_COOKIE_NAME,
  ACCESS_COOKIE_PATH,
  GUEST_COOKIE_NAME,
  GUEST_COOKIE_PATH,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
} from '../config/constants.js';
import {
  accessCookieOptions,
  clearAccessCookie,
  clearAuthCookies,
  guestCookieOptions,
  readCookie,
  refreshCookieOptions,
  setAuthCookies,
  setGuestCookie,
} from './cookies.js';

describe('auth cookies', () => {
  it('builds cookie options with expected paths, ttls, httpOnly, sameSite and secure flag', () => {
    expect(ACCESS_COOKIE_PATH).toBe('/');
    expect(REFRESH_COOKIE_PATH).toBe('/api/auth');
    expect(GUEST_COOKIE_PATH).toBe('/api');
    expect(accessCookieOptions({ cookieSecure: true })).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: ACCESS_COOKIE_PATH,
      maxAge: 15 * 60_000,
    });
    expect(refreshCookieOptions({ cookieSecure: false, refreshTokenTtlDays: 7 })).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: REFRESH_COOKIE_PATH,
      maxAge: 7 * 24 * 60 * 60_000,
    });
    expect(guestCookieOptions(true)).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: GUEST_COOKIE_PATH,
      maxAge: 30 * 24 * 60 * 60_000,
    });
  });

  it('sets guest cookie with httpOnly, lax, and 30d ttl', async () => {
    const app = express();
    app.post('/guest', (_req, res) => {
      setGuestCookie(res, 'guest-tok', false);
      res.sendStatus(204);
    });
    const res = await request(app).post('/guest');
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toContain(`${GUEST_COOKIE_NAME}=guest-tok`);
    expect(cookies[0]).toContain(`Path=${GUEST_COOKIE_PATH}`);
    expect(cookies[0]).toContain('Max-Age=2592000');
    expect(cookies[0]).toContain('HttpOnly');
    expect(cookies[0]).toContain('SameSite=Lax');
  });

  it('sets and clears auth cookies over HTTP with exact attributes', async () => {
    const app = express();
    app.use(cookieParser());
    app.post('/set', (_req, res) => {
      setAuthCookies(
        res,
        { accessToken: 'acc-123', refreshToken: 'ref-456' },
        { cookieSecure: true, accessTokenTtlMinutes: 15, refreshTokenTtlDays: 30 },
      );
      res.sendStatus(204);
    });
    app.post('/clear-access', (_req, res) => {
      clearAccessCookie(res, { cookieSecure: true });
      res.sendStatus(204);
    });
    app.post('/clear-all', (_req, res) => {
      clearAuthCookies(res, { cookieSecure: false });
      res.sendStatus(204);
    });
    app.get('/read', (req, res) => {
      res.json({
        access: readCookie(req, ACCESS_COOKIE_NAME) ?? null,
        refresh: readCookie(req, REFRESH_COOKIE_NAME) ?? null,
      });
    });

    const setRes = await request(app).post('/set');
    const setCookies = setRes.headers['set-cookie'] as unknown as string[];
    expect(setCookies).toHaveLength(2);
    expect(setCookies[0]).toContain(`${ACCESS_COOKIE_NAME}=acc-123`);
    expect(setCookies[0]).toContain(`Path=${ACCESS_COOKIE_PATH}`);
    expect(setCookies[0]).toContain('Max-Age=900');
    expect(setCookies[0]).toContain('HttpOnly');
    expect(setCookies[0]).toContain('SameSite=Lax');
    expect(setCookies[0]).toContain('Secure');

    expect(setCookies[1]).toContain(`${REFRESH_COOKIE_NAME}=ref-456`);
    expect(setCookies[1]).toContain(`Path=${REFRESH_COOKIE_PATH}`);
    expect(setCookies[1]).toContain('Max-Age=2592000');
    expect(setCookies[1]).toContain('HttpOnly');
    expect(setCookies[1]).toContain('SameSite=Lax');
    expect(setCookies[1]).toContain('Secure');

    const clearAccessRes = await request(app).post('/clear-access');
    const clearAccessHeaders = clearAccessRes.headers['set-cookie'] as unknown as string[];
    expect(clearAccessHeaders).toHaveLength(1);
    expect(clearAccessHeaders[0]).toContain(`${ACCESS_COOKIE_NAME}=;`);
    expect(clearAccessHeaders[0]).toContain(`Path=${ACCESS_COOKIE_PATH}`);
    expect(clearAccessHeaders[0]).toContain('Secure');

    const clearAllRes = await request(app).post('/clear-all');
    const clearAllHeaders = clearAllRes.headers['set-cookie'] as unknown as string[];
    expect(clearAllHeaders).toHaveLength(2);
    expect(clearAllHeaders[0]).toContain(`${ACCESS_COOKIE_NAME}=;`);
    expect(clearAllHeaders[1]).toContain(`${REFRESH_COOKIE_NAME}=;`);
    expect(clearAllHeaders[1]).toContain(`Path=${REFRESH_COOKIE_PATH}`);
    expect(clearAllHeaders[1]).not.toContain('Secure');

    const readRes = await request(app)
      .get('/read')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=tok-a; ${REFRESH_COOKIE_NAME}=`);
    expect(readRes.body).toEqual({ access: 'tok-a', refresh: null });
  });

  it('returns undefined when req.cookies is missing or non-string', () => {
    expect(readCookie({ cookies: undefined }, ACCESS_COOKIE_NAME)).toBeUndefined();
    expect(
      readCookie({ cookies: { [ACCESS_COOKIE_NAME]: 123 } }, ACCESS_COOKIE_NAME),
    ).toBeUndefined();
  });
});
