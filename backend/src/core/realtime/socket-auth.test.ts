import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { IncomingMessage } from 'node:http';
import type { ExtendedError } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import type { AuthUser } from '../auth/active-user.js';
import { signAccessToken } from '../auth/tokens.js';
import { ACCESS_COOKIE_NAME } from '../config/constants.js';
import type { Executor } from '../db/tx.js';
import {
  createSocketAuth,
  isAllowedOrigin,
  parseCookieValue,
  resolveClientIp,
  resolveExpectedOrigin,
} from './socket-auth.js';
import type {
  AuthenticableSocket,
  AuthenticatedSocketData,
  SocketAuthTransport,
} from './socket-auth.js';

const SECRET = 'test-socket-secret-at-least-32-chars!!';
const APP_URL = 'https://myhuquqpro.uz';
const NOW = new Date('2026-06-01T12:00:00Z');

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: randomUUID(),
    email: 'duel@example.uz',
    name: 'Duel Player',
    role: 'user',
    isOwner: false,
    locale: 'uz',
    proUntil: null,
    coins: 0,
    xp: 0,
    attemptsCount: 0,
    bestPercent: null,
    bestGrade: null,
    ...overrides,
  };
}

function makeReq(
  headers: Record<string, string | string[] | undefined> = {},
  remoteAddress = '127.0.0.1',
): IncomingMessage {
  return {
    headers,
    socket: { remoteAddress },
  } as unknown as IncomingMessage;
}

type FakeTransport = EventEmitter & SocketAuthTransport;

function makeTransport(readyState = 'open'): FakeTransport {
  const emitter = new EventEmitter() as FakeTransport;
  emitter.readyState = readyState;
  return emitter;
}

type FakeSocket = EventEmitter & AuthenticableSocket & { conn?: FakeTransport };

function makeSocket(options: { cookie?: string; conn?: FakeTransport } = {}): FakeSocket {
  const socket = new EventEmitter() as FakeSocket;
  socket.handshake = {
    headers: options.cookie !== undefined ? { cookie: options.cookie } : {},
  };
  socket.data = {} as AuthenticatedSocketData;
  socket.disconnect = vi.fn();
  if (options.conn !== undefined) {
    socket.conn = options.conn;
  }
  return socket;
}

function runAllowRequest(
  allowRequest: ReturnType<typeof createSocketAuth>['allowRequest'],
  req: IncomingMessage,
): Promise<{ err: string | null | undefined; success: boolean }> {
  return new Promise((resolve) => {
    allowRequest(req, (err, success) => {
      resolve({ err, success });
    });
  });
}

function runAuthenticate(
  authenticate: ReturnType<typeof createSocketAuth>['authenticate'],
  socket: AuthenticableSocket,
): Promise<ExtendedError | undefined> {
  return new Promise((resolve) => {
    authenticate(socket, (err) => {
      resolve(err);
    });
  });
}

describe('socket-auth helpers', () => {
  it('validates expected origin and rejects missing, null, invalid and mismatched origins', () => {
    const expected = resolveExpectedOrigin('https://myhuquqpro.uz/');
    expect(expected).toBe('https://myhuquqpro.uz');
    expect(() => resolveExpectedOrigin('data:text/html,hi')).toThrow(
      'appUrl must have a non-null origin',
    );

    expect(isAllowedOrigin('https://myhuquqpro.uz', expected)).toBe(true);
    expect(isAllowedOrigin('https://myhuquqpro.uz:443', expected)).toBe(true);
    expect(isAllowedOrigin(undefined, expected)).toBe(false);
    expect(isAllowedOrigin('', expected)).toBe(false);
    expect(isAllowedOrigin('null', expected)).toBe(false);
    expect(isAllowedOrigin('not-a-url', expected)).toBe(false);
    expect(isAllowedOrigin('data:text/html,test', expected)).toBe(false);
    expect(isAllowedOrigin('http://myhuquqpro.uz', expected)).toBe(false);
    expect(isAllowedOrigin('https://myhuquqpro.uz.evil.com', expected)).toBe(false);
    expect(isAllowedOrigin('https://myhuquqpro.uz:8443', expected)).toBe(false);
    expect(isAllowedOrigin(['https://myhuquqpro.uz'], expected)).toBe(false);
  });

  it('parses access cookie from cookie headers safely', () => {
    expect(parseCookieValue(undefined, ACCESS_COOKIE_NAME)).toBeUndefined();
    expect(parseCookieValue('other=1', ACCESS_COOKIE_NAME)).toBeUndefined();
    expect(parseCookieValue('malformed', ACCESS_COOKIE_NAME)).toBeUndefined();
    expect(parseCookieValue(`${ACCESS_COOKIE_NAME}=`, ACCESS_COOKIE_NAME)).toBeUndefined();
    expect(parseCookieValue(`${ACCESS_COOKIE_NAME}=%20`, ACCESS_COOKIE_NAME)).toBe(' ');
    expect(parseCookieValue(`${ACCESS_COOKIE_NAME}=%E0%A4%A`, ACCESS_COOKIE_NAME)).toBe('%E0%A4%A');
    expect(
      parseCookieValue(
        `foo=1; ${ACCESS_COOKIE_NAME}="tok.jwt.val"; ${ACCESS_COOKIE_NAME}=second`,
        ACCESS_COOKIE_NAME,
      ),
    ).toBe('tok.jwt.val');
  });

  it('resolves client IP respecting TRUST_PROXY', () => {
    expect(resolveClientIp(makeReq({ 'x-forwarded-for': '203.0.113.9' }, '127.0.0.1'), 0)).toBe(
      '127.0.0.1',
    );

    expect(
      resolveClientIp(makeReq({ 'x-forwarded-for': '198.51.100.1, 203.0.113.9' }, '127.0.0.1'), 1),
    ).toBe('203.0.113.9');

    expect(
      resolveClientIp(makeReq({ 'x-forwarded-for': '198.51.100.1, 203.0.113.9' }, '127.0.0.1'), 2),
    ).toBe('198.51.100.1');

    expect(
      resolveClientIp(
        makeReq({ 'x-forwarded-for': ['198.51.100.1', '203.0.113.9'] }, '127.0.0.1'),
        1,
      ),
    ).toBe('203.0.113.9');

    expect(resolveClientIp(makeReq({ 'x-forwarded-for': 'not-an-ip' }, '127.0.0.1'), 1)).toBe(
      '127.0.0.1',
    );

    expect(resolveClientIp(makeReq({}, '::ffff:10.0.0.5'), 0)).toBe('10.0.0.5');
    expect(resolveClientIp({ headers: {} }, 1)).toBe('0.0.0.0');
  });
});

describe('createSocketAuth allowRequest', () => {
  it('enforces origin and 20/min per-IP handshake limit with Redis and memory fallback', async () => {
    const client = new FakeRedisClient();
    const captured = captureLogger();
    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 1,
      redis: fakeRedisHandle(client, true),
      logger: captured.logger,
      loadActiveUser: vi.fn(),
      rateLimitTimeoutMs: 20,
    });

    try {
      const badOrigin = await runAllowRequest(
        auth.allowRequest,
        makeReq({ origin: 'https://evil.com', 'x-forwarded-for': '203.0.113.10' }),
      );
      expect(badOrigin).toEqual({ err: 'Forbidden origin', success: false });

      for (let i = 0; i < 20; i += 1) {
        const res = await runAllowRequest(
          auth.allowRequest,
          makeReq({ origin: APP_URL, 'x-forwarded-for': '203.0.113.10' }),
        );
        expect(res).toEqual({ err: null, success: true });
      }

      const blocked = await runAllowRequest(
        auth.allowRequest,
        makeReq({ origin: APP_URL, 'x-forwarded-for': '203.0.113.10' }),
      );
      expect(blocked).toEqual({ err: 'Too many handshake requests', success: false });
      expect(client.counters.get('mhp:rl:socket-handshake:203.0.113.10')).toBe(21);

      const otherIp = await runAllowRequest(
        auth.allowRequest,
        makeReq({ origin: APP_URL, 'x-forwarded-for': '203.0.113.11' }),
      );
      expect(otherIp).toEqual({ err: null, success: true });

      client.mode = 'fail';
      const fallback = await runAllowRequest(
        auth.allowRequest,
        makeReq({ origin: APP_URL, 'x-forwarded-for': '203.0.113.12' }),
      );
      expect(fallback).toEqual({ err: null, success: true });
      expect(captured.lines.some((line) => line.level === LEVEL.warn)).toBe(true);
    } finally {
      auth.close();
    }
  });

  it('ignores X-Forwarded-For when TRUST_PROXY is 0 and works without Redis', async () => {
    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captureLogger().logger,
      loadActiveUser: vi.fn(),
      handshakeLimit: 2,
    });

    try {
      expect(
        await runAllowRequest(
          auth.allowRequest,
          makeReq({ origin: APP_URL, 'x-forwarded-for': '198.51.100.1' }, '127.0.0.1'),
        ),
      ).toEqual({ err: null, success: true });
      expect(
        await runAllowRequest(
          auth.allowRequest,
          makeReq({ origin: APP_URL, 'x-forwarded-for': '198.51.100.2' }, '127.0.0.1'),
        ),
      ).toEqual({ err: null, success: true });
      expect(
        await runAllowRequest(
          auth.allowRequest,
          makeReq({ origin: APP_URL, 'x-forwarded-for': '198.51.100.3' }, '127.0.0.1'),
        ),
      ).toEqual({ err: 'Too many handshake requests', success: false });
    } finally {
      auth.close();
    }
  });
});

describe('createSocketAuth authenticate', () => {
  it('authenticates active users, rejects invalid/blocked sessions, and loads via db executor', async () => {
    const user = makeUser();
    const token = await signAccessToken(
      { sub: user.id, role: user.role },
      { secret: SECRET, now: NOW },
    );
    const expiredToken = await signAccessToken(
      { sub: user.id, role: user.role },
      { secret: SECRET, now: new Date(NOW.getTime() - 20 * 60_000) },
    );
    const nonUuidToken = await signAccessToken(
      { sub: 'not-a-uuid', role: user.role },
      { secret: SECRET, now: NOW },
    );

    const loadActiveUser = vi.fn((id: string) =>
      Promise.resolve(id === user.id ? user : undefined),
    );
    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captureLogger().logger,
      loadActiveUser,
      now: () => NOW,
    });

    try {
      expect((await runAuthenticate(auth.authenticate, makeSocket()))?.data).toEqual({
        code: 'UNAUTHORIZED',
      });
      expect(
        (
          await runAuthenticate(
            auth.authenticate,
            makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=bad` }),
          )
        )?.data,
      ).toEqual({ code: 'UNAUTHORIZED' });
      expect(
        (
          await runAuthenticate(
            auth.authenticate,
            makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${expiredToken}` }),
          )
        )?.data,
      ).toEqual({ code: 'UNAUTHORIZED' });
      expect(
        (
          await runAuthenticate(
            auth.authenticate,
            makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${nonUuidToken}` }),
          )
        )?.data,
      ).toEqual({ code: 'UNAUTHORIZED' });

      const blockedToken = await signAccessToken(
        { sub: randomUUID(), role: 'user' },
        { secret: SECRET, now: NOW },
      );
      expect(
        (
          await runAuthenticate(
            auth.authenticate,
            makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${blockedToken}` }),
          )
        )?.data,
      ).toEqual({ code: 'UNAUTHORIZED' });

      const socket = makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` });
      const err = await runAuthenticate(auth.authenticate, socket);
      expect(err).toBeUndefined();
      expect(socket.data.user).toEqual(user);
      expect(auth.getActiveSocketCount(user.id)).toBe(1);
    } finally {
      auth.close();
    }

    const fakeDb = {
      select: () => ({
        from: () => ({
          where: () => Promise.resolve([user]),
        }),
      }),
    } as unknown as Executor;
    const dbAuth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captureLogger().logger,
      db: fakeDb,
      now: () => NOW,
    });

    try {
      const socket = makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` });
      expect(await runAuthenticate(dbAuth.authenticate, socket)).toBeUndefined();
      expect(socket.data.user).toEqual(user);
    } finally {
      dbAuth.close();
    }
  });

  it('rejects with INTERNAL when loadActiveUser throws unexpectedly', async () => {
    const userId = randomUUID();
    const token = await signAccessToken(
      { sub: userId, role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const captured = captureLogger();
    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captured.logger,
      loadActiveUser: () => Promise.reject(new Error('db down')),
      now: () => NOW,
    });

    try {
      const err = await runAuthenticate(
        auth.authenticate,
        makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
      );
      expect(err?.data).toEqual({ code: 'INTERNAL' });
      expect(auth.getActiveSocketCount(userId)).toBe(0);
      expect(captured.lines.some((line) => line.level === LEVEL.error)).toBe(true);
    } finally {
      auth.close();
    }
  });

  it('enforces max 3 concurrent sockets per user and decrements reliably on disconnect/abort', async () => {
    const user1 = makeUser();
    const user2 = makeUser();
    const token1 = await signAccessToken(
      { sub: user1.id, role: 'user' },
      { secret: SECRET, now: NOW },
    );
    const token2 = await signAccessToken(
      { sub: user2.id, role: 'user' },
      { secret: SECRET, now: NOW },
    );

    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captureLogger().logger,
      loadActiveUser: (id) =>
        Promise.resolve(id === user1.id ? user1 : id === user2.id ? user2 : undefined),
      now: () => NOW,
    });

    try {
      const sockets: FakeSocket[] = [];
      for (let i = 0; i < 3; i += 1) {
        const s = makeSocket({
          cookie: `${ACCESS_COOKIE_NAME}=${token1}`,
          conn: makeTransport('open'),
        });
        expect(await runAuthenticate(auth.authenticate, s)).toBeUndefined();
        sockets.push(s);
      }
      expect(auth.getActiveSocketCount(user1.id)).toBe(3);

      const fourth = makeSocket({
        cookie: `${ACCESS_COOKIE_NAME}=${token1}`,
        conn: makeTransport('open'),
      });
      expect((await runAuthenticate(auth.authenticate, fourth))?.data).toEqual({
        code: 'TOO_MANY_CONNECTIONS',
      });
      expect(auth.getActiveSocketCount(user1.id)).toBe(3);

      const otherUserSocket = makeSocket({
        cookie: `${ACCESS_COOKIE_NAME}=${token2}`,
        conn: makeTransport('open'),
      });
      expect(await runAuthenticate(auth.authenticate, otherUserSocket)).toBeUndefined();
      expect(auth.getActiveSocketCount(user2.id)).toBe(1);

      sockets[0]!.emit('disconnect', 'client namespace disconnect');
      sockets[0]!.emit('disconnect', 'duplicate');
      sockets[0]!.conn!.emit('close');
      expect(auth.getActiveSocketCount(user1.id)).toBe(2);

      sockets[1]!.conn!.emit('close');
      expect(auth.getActiveSocketCount(user1.id)).toBe(1);

      const replacement = makeSocket({
        cookie: `${ACCESS_COOKIE_NAME}=${token1}`,
        conn: makeTransport('open'),
      });
      expect(await runAuthenticate(auth.authenticate, replacement)).toBeUndefined();
      expect(auth.getActiveSocketCount(user1.id)).toBe(2);
    } finally {
      auth.close();
    }
  });

  it('prevents concurrent handshakes from exceeding max 3 and handles handshake abort', async () => {
    const user = makeUser();
    const token = await signAccessToken(
      { sub: user.id, role: 'user' },
      { secret: SECRET, now: NOW },
    );

    let releaseFirstLookup: (() => void) | undefined;
    let firstCall = true;
    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captureLogger().logger,
      loadActiveUser: async () => {
        if (firstCall) {
          firstCall = false;
          await new Promise<void>((resolve) => {
            releaseFirstLookup = resolve;
          });
        }
        return user;
      },
      now: () => NOW,
    });

    try {
      const abortedConn = makeTransport('open');
      const abortedSocket = makeSocket({
        cookie: `${ACCESS_COOKIE_NAME}=${token}`,
        conn: abortedConn,
      });
      const abortedPromise = runAuthenticate(auth.authenticate, abortedSocket);
      await vi.waitFor(() => {
        expect(releaseFirstLookup).toBeDefined();
      });
      abortedConn.readyState = 'closed';
      abortedConn.emit('close');
      releaseFirstLookup!();
      expect((await abortedPromise)?.data).toEqual({ code: 'UNAUTHORIZED' });
      expect(auth.getActiveSocketCount(user.id)).toBe(0);

      const closedAlready = makeSocket({
        cookie: `${ACCESS_COOKIE_NAME}=${token}`,
        conn: makeTransport('closed'),
      });
      expect((await runAuthenticate(auth.authenticate, closedAlready))?.data).toEqual({
        code: 'UNAUTHORIZED',
      });

      const results = await Promise.all([
        runAuthenticate(
          auth.authenticate,
          makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
        ),
        runAuthenticate(
          auth.authenticate,
          makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
        ),
        runAuthenticate(
          auth.authenticate,
          makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
        ),
        runAuthenticate(
          auth.authenticate,
          makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
        ),
      ]);
      const allowedCount = results.filter((r) => r === undefined).length;
      const rejected = results.filter((r) => r !== undefined);
      expect(allowedCount).toBe(3);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]!.data).toEqual({ code: 'TOO_MANY_CONNECTIONS' });
      expect(auth.getActiveSocketCount(user.id)).toBe(3);
    } finally {
      auth.close();
    }
  });

  it('disconnects at the access token exp, clears the timer on disconnect, and exposes the loader', async () => {
    const user = makeUser();
    const token = await signAccessToken(
      { sub: user.id, role: user.role },
      { secret: SECRET, now: NOW, ttlMinutes: 1 },
    );
    const loadActiveUser = vi.fn(() => Promise.resolve(user));
    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captureLogger().logger,
      loadActiveUser,
      now: () => NOW,
    });

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const expiring = makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` });
      const leaving = makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` });
      expect(await runAuthenticate(auth.authenticate, expiring)).toBeUndefined();
      expect(await runAuthenticate(auth.authenticate, leaving)).toBeUndefined();

      leaving.emit('disconnect', 'client namespace disconnect');
      vi.advanceTimersByTime(59_999);
      expect(expiring.disconnect).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(expiring.disconnect).toHaveBeenCalledWith(true);
      expect(leaving.disconnect).not.toHaveBeenCalled();

      expect(await auth.loadActiveUser(user.id)).toBe(user);
      expect(loadActiveUser).toHaveBeenCalledWith(user.id);
    } finally {
      vi.useRealTimers();
      auth.close();
    }
  });

  it('caps the expiry timer delay instead of firing immediately for far-future tokens', async () => {
    const user = makeUser();
    const token = await signAccessToken(
      { sub: user.id, role: user.role },
      { secret: SECRET, now: NOW },
    );
    const auth = createSocketAuth({
      appUrl: APP_URL,
      jwtAccessSecret: SECRET,
      trustProxy: 0,
      redis: null,
      logger: captureLogger().logger,
      loadActiveUser: () => Promise.resolve(user),
      now: () => new Date(0),
    });

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const socket = makeSocket({ cookie: `${ACCESS_COOKIE_NAME}=${token}` });
      expect(await runAuthenticate(auth.authenticate, socket)).toBeUndefined();
      vi.advanceTimersByTime(60_000);
      expect(socket.disconnect).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      auth.close();
    }
  });
});
