import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE_NAME,
  ACCESS_COOKIE_PATH,
  ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
  GUEST_COOKIE_NAME,
  GUEST_COOKIE_PATH,
  GUEST_COOKIE_TTL_DAYS,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  REFRESH_TOKEN_TTL_DAYS_DEFAULT,
} from '../config/constants.js';

export type AuthCookieConfig = {
  cookieSecure: boolean;
  accessTokenTtlMinutes?: number;
  refreshTokenTtlDays?: number;
};

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

function baseCookieOptions(path: string, secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path,
  };
}

export function accessCookieOptions(config: AuthCookieConfig): CookieOptions {
  const ttlMinutes = config.accessTokenTtlMinutes ?? ACCESS_TOKEN_TTL_MINUTES_DEFAULT;
  return {
    ...baseCookieOptions(ACCESS_COOKIE_PATH, config.cookieSecure),
    maxAge: ttlMinutes * MS_PER_MINUTE,
  };
}

export function refreshCookieOptions(config: AuthCookieConfig): CookieOptions {
  const ttlDays = config.refreshTokenTtlDays ?? REFRESH_TOKEN_TTL_DAYS_DEFAULT;
  return {
    ...baseCookieOptions(REFRESH_COOKIE_PATH, config.cookieSecure),
    maxAge: ttlDays * MS_PER_DAY,
  };
}

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
  config: AuthCookieConfig,
): void {
  res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, accessCookieOptions(config));
  res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(config));
}

export function clearAccessCookie(
  res: Response,
  config: Pick<AuthCookieConfig, 'cookieSecure'>,
): void {
  res.clearCookie(ACCESS_COOKIE_NAME, baseCookieOptions(ACCESS_COOKIE_PATH, config.cookieSecure));
}

export function clearAuthCookies(
  res: Response,
  config: Pick<AuthCookieConfig, 'cookieSecure'>,
): void {
  clearAccessCookie(res, config);
  res.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions(REFRESH_COOKIE_PATH, config.cookieSecure));
}

export function guestCookieOptions(cookieSecure: boolean): CookieOptions {
  return {
    ...baseCookieOptions(GUEST_COOKIE_PATH, cookieSecure),
    maxAge: GUEST_COOKIE_TTL_DAYS * MS_PER_DAY,
  };
}

export function setGuestCookie(res: Response, token: string, cookieSecure: boolean): void {
  res.cookie(GUEST_COOKIE_NAME, token, guestCookieOptions(cookieSecure));
}

export function readCookie(req: { cookies?: unknown }, name: string): string | undefined {
  const bag: unknown = req.cookies;
  if (typeof bag !== 'object' || bag === null) return undefined;
  const value = (bag as Record<string, unknown>)[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
