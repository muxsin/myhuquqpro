import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import { ipKeyGenerator } from 'express-rate-limit';
import type { Options as RateLimitOptions } from 'express-rate-limit';
import { decodeJwt } from 'jose';
import type { ExtendedError } from 'socket.io';
import { z } from 'zod';
import { findActiveUserById } from '../auth/active-user.js';
import type { AuthUser } from '../auth/active-user.js';
import { verifyAccessToken } from '../auth/tokens.js';
import type { AccessTokenPayload } from '../auth/tokens.js';
import { FallbackRateLimitStore } from '../cache/rate-limit-store.js';
import type { RedisHandle } from '../cache/redis.js';
import { ACCESS_COOKIE_NAME } from '../config/constants.js';
import {
  SOCKET_HANDSHAKE_RATE_LIMIT,
  SOCKET_HANDSHAKE_RATE_WINDOW_MS,
  SOCKET_MAX_PER_USER,
  SOCKET_MAX_TIMER_DELAY_MS,
} from '../config/duels.js';
import type { Executor } from '../db/tx.js';
import type { Logger } from '../logger/logger.js';

export type AuthenticatedSocketData = {
  user: AuthUser;
};

export type SocketAuthTransport = {
  readyState: string;
  once: (event: 'close', listener: () => void) => unknown;
  off?: ((event: 'close', listener: () => void) => unknown) | undefined;
};

export type AuthenticableSocket = {
  handshake: {
    headers: {
      cookie?: string | undefined;
    };
  };
  data: AuthenticatedSocketData;
  disconnect: (close?: boolean) => unknown;
  once: (event: 'disconnect', listener: () => void) => unknown;
  off?: ((event: 'disconnect', listener: () => void) => unknown) | undefined;
  conn?: SocketAuthTransport | undefined;
};

export type SocketAuthConfig = {
  appUrl: string;
  jwtAccessSecret: string;
  trustProxy: number;
  redis: RedisHandle | null;
  logger: Logger;
  now?: (() => Date) | undefined;
  handshakeLimit?: number | undefined;
  handshakeWindowMs?: number | undefined;
  maxSocketsPerUser?: number | undefined;
  rateLimitTimeoutMs?: number | undefined;
} & (
  | { db: Executor; loadActiveUser?: never }
  | { db?: never; loadActiveUser: (userId: string) => Promise<AuthUser | undefined> }
);

export type SocketAuthHandler = {
  allowRequest: (
    req: IncomingMessage,
    callback: (err: string | null | undefined, success: boolean) => void,
  ) => void;
  authenticate: (socket: AuthenticableSocket, next: (err?: ExtendedError) => void) => void;
  getActiveSocketCount: (userId: string) => number;
  loadActiveUser: (userId: string) => Promise<AuthUser | undefined>;
  close: () => void;
};

const uuidSchema = z.uuid();

function createSocketAuthError(code: string, message: string): ExtendedError {
  const error: ExtendedError = new Error(message);
  error.data = { code };
  return error;
}

export function resolveExpectedOrigin(appUrl: string): string {
  const origin = new URL(appUrl).origin;
  if (origin === 'null') {
    throw new Error('appUrl must have a non-null origin');
  }
  return origin;
}

export function isAllowedOrigin(
  rawOrigin: string | string[] | undefined,
  expectedOrigin: string,
): boolean {
  if (typeof rawOrigin !== 'string' || rawOrigin.length === 0) return false;
  try {
    const parsedOrigin = new URL(rawOrigin).origin;
    return parsedOrigin !== 'null' && parsedOrigin === expectedOrigin;
  } catch {
    return false;
  }
}

export function parseCookieValue(
  cookieHeader: string | undefined,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const segment of cookieHeader.split(';')) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim();
    if (key !== name) continue;
    let value = segment.slice(eqIndex + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1);
    }
    if (value.length === 0) return undefined;
    try {
      const decoded = decodeURIComponent(value);
      return decoded.length > 0 ? decoded : undefined;
    } catch {
      return value;
    }
  }
  return undefined;
}

function parseForwardedFor(header: string | string[] | undefined): string[] {
  const raw = Array.isArray(header) ? header.join(',') : header;
  if (!raw) return [];
  const parts: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed.length > 0) parts.push(trimmed);
  }
  return parts.reverse();
}

export type ClientIpRequest = Pick<IncomingMessage, 'headers'> & {
  socket?: { remoteAddress?: string | undefined } | undefined;
};

export function resolveClientIp(req: ClientIpRequest, trustProxy: number): string {
  const remoteAddress = req.socket?.remoteAddress ?? '0.0.0.0';
  if (trustProxy <= 0) {
    return ipKeyGenerator(remoteAddress);
  }
  const addrs = [remoteAddress, ...parseForwardedFor(req.headers['x-forwarded-for'])];
  const candidate = addrs[Math.min(trustProxy, addrs.length - 1)] ?? remoteAddress;
  const resolved = isIP(candidate) !== 0 ? candidate : remoteAddress;
  return ipKeyGenerator(resolved);
}

export function createSocketAuth(config: SocketAuthConfig): SocketAuthHandler {
  const expectedOrigin = resolveExpectedOrigin(config.appUrl);
  const handshakeLimit = config.handshakeLimit ?? SOCKET_HANDSHAKE_RATE_LIMIT;
  const handshakeWindowMs = config.handshakeWindowMs ?? SOCKET_HANDSHAKE_RATE_WINDOW_MS;
  const maxSocketsPerUser = config.maxSocketsPerUser ?? SOCKET_MAX_PER_USER;
  const loadUser =
    config.loadActiveUser ?? ((userId: string) => findActiveUserById(config.db, userId));

  const handshakeStore = new FallbackRateLimitStore({
    redis: config.redis,
    logger: config.logger,
    name: 'socket-handshake',
    ...(config.rateLimitTimeoutMs !== undefined ? { timeoutMs: config.rateLimitTimeoutMs } : {}),
  });
  handshakeStore.init({ windowMs: handshakeWindowMs } as RateLimitOptions);

  const activeSocketsByUser = new Map<string, number>();

  const allowRequest: SocketAuthHandler['allowRequest'] = (req, callback) => {
    if (!isAllowedOrigin(req.headers.origin, expectedOrigin)) {
      callback('Forbidden origin', false);
      return;
    }

    const ip = resolveClientIp(req, config.trustProxy);
    handshakeStore
      .increment(ip)
      .then((result) => {
        if (result.totalHits > handshakeLimit) {
          callback('Too many handshake requests', false);
          return;
        }
        callback(null, true);
      })
      .catch((error: unknown) => {
        config.logger.error({ err: error }, 'socket handshake rate check failed');
        callback('Handshake check failed', false);
      });
  };

  async function verifySocket(
    socket: AuthenticableSocket,
    next: (err?: ExtendedError) => void,
  ): Promise<void> {
    const conn = socket.conn;
    if (conn && conn.readyState !== 'open') {
      next(createSocketAuthError('UNAUTHORIZED', 'Connection closed'));
      return;
    }

    const abortState = { aborted: false };
    const onAbort = (): void => {
      abortState.aborted = true;
    };
    conn?.once('close', onAbort);

    let user: AuthUser | undefined;
    let tokenExpMs: number | undefined;
    try {
      const token = parseCookieValue(socket.handshake.headers.cookie, ACCESS_COOKIE_NAME);
      if (!token) {
        next(createSocketAuthError('UNAUTHORIZED', 'Authentication required'));
        return;
      }

      let payload: AccessTokenPayload;
      try {
        const currentDate = config.now?.();
        payload = await verifyAccessToken(
          token,
          currentDate
            ? { secret: config.jwtAccessSecret, currentDate }
            : { secret: config.jwtAccessSecret },
        );
      } catch {
        next(createSocketAuthError('UNAUTHORIZED', 'Authentication required'));
        return;
      }

      if (!uuidSchema.safeParse(payload.sub).success) {
        next(createSocketAuthError('UNAUTHORIZED', 'Authentication required'));
        return;
      }
      tokenExpMs = (decodeJwt(token).exp ?? 0) * 1000;

      user = await loadUser(payload.sub);
      if (!user) {
        next(createSocketAuthError('UNAUTHORIZED', 'Authentication required'));
        return;
      }
    } finally {
      conn?.off?.('close', onAbort);
    }

    if (abortState.aborted || (conn && conn.readyState !== 'open')) {
      next(createSocketAuthError('UNAUTHORIZED', 'Connection closed'));
      return;
    }

    const currentCount = activeSocketsByUser.get(user.id) ?? 0;
    if (currentCount >= maxSocketsPerUser) {
      next(createSocketAuthError('TOO_MANY_CONNECTIONS', 'Too many active connections'));
      return;
    }

    activeSocketsByUser.set(user.id, currentCount + 1);
    const userId = user.id;
    const nowMs = (config.now?.() ?? new Date()).getTime();
    const expiryTimer = setTimeout(
      () => {
        socket.disconnect(true);
      },
      Math.min(Math.max(0, tokenExpMs - nowMs), SOCKET_MAX_TIMER_DELAY_MS),
    );
    expiryTimer.unref();
    let released = false;
    const release = (): void => {
      if (released) return;
      released = true;
      clearTimeout(expiryTimer);
      socket.off?.('disconnect', release);
      conn?.off?.('close', release);
      const count = activeSocketsByUser.get(userId) ?? 0;
      if (count <= 1) {
        activeSocketsByUser.delete(userId);
      } else {
        activeSocketsByUser.set(userId, count - 1);
      }
    };

    socket.once('disconnect', release);
    conn?.once('close', release);

    socket.data = { ...socket.data, user };
    next();
  }

  const authenticate: SocketAuthHandler['authenticate'] = (socket, next) => {
    void verifySocket(socket, next).catch((error: unknown) => {
      config.logger.error({ err: error }, 'socket authentication failed');
      next(createSocketAuthError('INTERNAL', 'Authentication failed'));
    });
  };

  return {
    allowRequest,
    authenticate,
    getActiveSocketCount: (userId) => activeSocketsByUser.get(userId) ?? 0,
    loadActiveUser: loadUser,
    close: () => {
      handshakeStore.shutdown();
      activeSocketsByUser.clear();
    },
  };
}
