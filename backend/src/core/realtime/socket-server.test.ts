import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as createClient } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import type { AuthUser } from '../auth/active-user.js';
import { signAccessToken } from '../auth/tokens.js';
import { ACCESS_COOKIE_NAME } from '../config/constants.js';
import {
  SOCKET_IO_PATH,
  SOCKET_MAX_HTTP_BUFFER_SIZE,
  SOCKET_PING_INTERVAL_MS,
  SOCKET_PING_TIMEOUT_MS,
} from '../config/duels.js';
import type { Executor } from '../db/tx.js';
import { createSocketServer } from './socket-server.js';
import type { SocketServerDeps, SocketServerHandle } from './socket-server.js';

const SECRET = 'test-socket-server-secret-at-least-32!';
const APP_URL = 'https://myhuquqpro.uz';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: randomUUID(),
    email: 'live@example.uz',
    name: 'Live Player',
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

type TestRig = {
  baseUrl: string;
  handle: SocketServerHandle;
  clients: ClientSocket[];
  closeAll: () => Promise<void>;
};

const activeRigs: TestRig[] = [];

afterEach(async () => {
  for (const rig of activeRigs.splice(0)) {
    await rig.closeAll();
  }
});

async function startServer(
  overrides: Partial<Omit<SocketServerDeps, 'httpServer'>> & {
    loadActiveUser?: (userId: string) => Promise<AuthUser | undefined>;
    db?: Executor;
  } = {},
): Promise<TestRig> {
  const httpServer = createServer((_req, res) => {
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', resolve);
  });

  const address = httpServer.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const clients: ClientSocket[] = [];

  const handle = createSocketServer({
    httpServer,
    env: {
      APP_URL,
      JWT_ACCESS_SECRET: SECRET,
      TRUST_PROXY: 0,
      ...overrides.env,
    },
    redis: overrides.redis ?? null,
    logger: overrides.logger ?? captureLogger().logger,
    now: overrides.now,
    handshakeLimit: overrides.handshakeLimit,
    handshakeWindowMs: overrides.handshakeWindowMs,
    maxSocketsPerUser: overrides.maxSocketsPerUser,
    rateLimitTimeoutMs: overrides.rateLimitTimeoutMs,
    ...(overrides.db !== undefined
      ? { db: overrides.db }
      : { loadActiveUser: overrides.loadActiveUser ?? (() => Promise.resolve(undefined)) }),
  });

  const rig: TestRig = {
    baseUrl,
    handle,
    clients,
    closeAll: async () => {
      for (const client of clients) {
        client.disconnect();
      }
      await handle.close();
      await new Promise<void>((resolve) => {
        httpServer.close(() => {
          resolve();
        });
      });
    },
  };
  activeRigs.push(rig);
  return rig;
}

function connectClient(
  rig: TestRig,
  options: { origin?: string; cookie?: string; transports?: ('polling' | 'websocket')[] } = {},
): Promise<ClientSocket> {
  const headers: Record<string, string> = {};
  if (options.origin !== undefined) headers['origin'] = options.origin;
  if (options.cookie !== undefined) headers['cookie'] = options.cookie;

  const client = createClient(rig.baseUrl, {
    path: SOCKET_IO_PATH,
    transports: options.transports ?? ['websocket'],
    reconnection: false,
    extraHeaders: headers,
  });
  rig.clients.push(client);

  return new Promise((resolve, reject) => {
    client.once('connect', () => {
      resolve(client);
    });
    client.once('connect_error', (err) => {
      reject(err);
    });
  });
}

describe('createSocketServer', () => {
  it('configures path, buffer size, ping intervals and disables client bundle serving', async () => {
    const rig = await startServer();
    expect(rig.handle.io.path()).toBe(SOCKET_IO_PATH);
    expect(rig.handle.io.serveClient()).toBe(false);
    expect(rig.handle.io.engine.opts.maxHttpBufferSize).toBe(SOCKET_MAX_HTTP_BUFFER_SIZE);
    expect(rig.handle.io.engine.opts.pingInterval).toBe(SOCKET_PING_INTERVAL_MS);
    expect(rig.handle.io.engine.opts.pingTimeout).toBe(SOCKET_PING_TIMEOUT_MS);

    const res = await fetch(`${rig.baseUrl}${SOCKET_IO_PATH}/socket.io.js`);
    expect(res.status).toBe(400);

    const corsRes = await fetch(`${rig.baseUrl}${SOCKET_IO_PATH}/?EIO=4&transport=polling`, {
      headers: { origin: APP_URL },
    });
    expect(corsRes.status).toBe(200);
    expect(corsRes.headers.get('access-control-allow-origin')).toBe(APP_URL);
    expect(corsRes.headers.get('access-control-allow-credentials')).toBe('true');

    const badCorsRes = await fetch(`${rig.baseUrl}${SOCKET_IO_PATH}/?EIO=4&transport=polling`, {
      headers: { origin: 'https://evil.com' },
    });
    expect(badCorsRes.status).toBe(403);
    expect(badCorsRes.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('rejects missing, null, wrong Origin and unauthenticated handshakes', async () => {
    const user = makeUser();
    const token = await signAccessToken({ sub: user.id, role: 'user' }, { secret: SECRET });
    const rig = await startServer({
      loadActiveUser: (id) => Promise.resolve(id === user.id ? user : undefined),
    });

    await expect(
      connectClient(rig, { cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
    ).rejects.toThrow();

    await expect(
      connectClient(rig, { origin: 'null', cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
    ).rejects.toThrow();

    await expect(
      connectClient(rig, { origin: 'https://evil.com', cookie: `${ACCESS_COOKIE_NAME}=${token}` }),
    ).rejects.toThrow();

    await expect(connectClient(rig, { origin: APP_URL })).rejects.toThrow();

    const blockedToken = await signAccessToken(
      { sub: randomUUID(), role: 'user' },
      { secret: SECRET },
    );
    await expect(
      connectClient(rig, { origin: APP_URL, cookie: `${ACCESS_COOKIE_NAME}=${blockedToken}` }),
    ).rejects.toThrow();
  });

  it('authenticates active users, attaches socket.data.user, enforces max 3 sockets, and frees slots on disconnect', async () => {
    const user = makeUser();
    const token = await signAccessToken({ sub: user.id, role: 'user' }, { secret: SECRET });
    const rig = await startServer({
      loadActiveUser: (id) => Promise.resolve(id === user.id ? user : undefined),
    });

    const connectedUserIds: string[] = [];
    rig.handle.io.on('connection', (socket) => {
      connectedUserIds.push(socket.data.user.id);
    });

    const c1 = await connectClient(rig, {
      origin: APP_URL,
      cookie: `${ACCESS_COOKIE_NAME}=${token}`,
    });
    const c2 = await connectClient(rig, {
      origin: APP_URL,
      cookie: `${ACCESS_COOKIE_NAME}=${token}`,
    });
    const c3 = await connectClient(rig, {
      origin: APP_URL,
      cookie: `${ACCESS_COOKIE_NAME}=${token}`,
    });
    expect(connectedUserIds).toEqual([user.id, user.id, user.id]);

    let fourthErrorData: unknown;
    try {
      await connectClient(rig, { origin: APP_URL, cookie: `${ACCESS_COOKIE_NAME}=${token}` });
    } catch (err) {
      fourthErrorData = (err as Error & { data?: unknown }).data;
    }
    expect(fourthErrorData).toEqual({ code: 'TOO_MANY_CONNECTIONS' });

    const disconnected = new Promise<void>((resolve) => {
      rig.handle.io.sockets.sockets.get(c1.id!)?.once('disconnect', () => {
        resolve();
      });
    });
    c1.disconnect();
    await disconnected;

    const c4 = await connectClient(rig, {
      origin: APP_URL,
      cookie: `${ACCESS_COOKIE_NAME}=${token}`,
    });
    expect(c4.connected).toBe(true);
    expect(c2.connected).toBe(true);
    expect(c3.connected).toBe(true);
  });

  it('enforces per-IP handshake rate limit across real HTTP handshakes', async () => {
    const user = makeUser();
    const token = await signAccessToken({ sub: user.id, role: 'user' }, { secret: SECRET });
    const rig = await startServer({
      loadActiveUser: () => Promise.resolve(user),
    });

    for (let i = 0; i < 20; i += 1) {
      const res = await fetch(`${rig.baseUrl}${SOCKET_IO_PATH}/?EIO=4&transport=polling`, {
        headers: { origin: APP_URL },
      });
      expect(res.status).toBe(200);
    }

    const rateLimited = await fetch(`${rig.baseUrl}${SOCKET_IO_PATH}/?EIO=4&transport=polling`, {
      headers: { origin: APP_URL, cookie: `${ACCESS_COOKIE_NAME}=${token}` },
    });
    expect(rateLimited.status).toBe(403);
  });

  it('closes oversized payloads exceeding maxHttpBufferSize 4096 bytes', async () => {
    const user = makeUser();
    const token = await signAccessToken({ sub: user.id, role: 'user' }, { secret: SECRET });
    const rig = await startServer({
      loadActiveUser: () => Promise.resolve(user),
    });

    const received: string[] = [];
    rig.handle.io.on('connection', (socket) => {
      socket.on('ping-payload', (data: unknown) => {
        received.push(String(data));
      });
    });

    const client = await connectClient(rig, {
      origin: APP_URL,
      cookie: `${ACCESS_COOKIE_NAME}=${token}`,
    });

    const disconnected = new Promise<void>((resolve) => {
      client.once('disconnect', () => {
        resolve();
      });
    });

    client.emit('ping-payload', 'x'.repeat(SOCKET_MAX_HTTP_BUFFER_SIZE + 512));
    await disconnected;
    expect(received).toEqual([]);
  });

  it('does not count aborted mid-handshake connections against max sockets', async () => {
    const user = makeUser();
    const token = await signAccessToken({ sub: user.id, role: 'user' }, { secret: SECRET });
    let unblockAbort: (() => void) | undefined;
    let first = true;

    const rig = await startServer({
      loadActiveUser: async () => {
        if (first) {
          first = false;
          await new Promise<void>((resolve) => {
            unblockAbort = resolve;
          });
        }
        return user;
      },
    });

    const abortingClient = createClient(rig.baseUrl, {
      path: SOCKET_IO_PATH,
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: { origin: APP_URL, cookie: `${ACCESS_COOKIE_NAME}=${token}` },
    });
    rig.clients.push(abortingClient);

    await vi.waitFor(() => {
      expect(unblockAbort).toBeDefined();
    });
    abortingClient.disconnect();
    unblockAbort!();

    for (let i = 0; i < 3; i += 1) {
      const client = await connectClient(rig, {
        origin: APP_URL,
        cookie: `${ACCESS_COOKIE_NAME}=${token}`,
      });
      expect(client.connected).toBe(true);
    }
  });

  it('authenticates via db executor and disconnects clients cleanly on close()', async () => {
    const user = makeUser();
    const token = await signAccessToken({ sub: user.id, role: 'user' }, { secret: SECRET });
    const fakeDb = {
      select: () => ({
        from: () => ({
          where: () => Promise.resolve([user]),
        }),
      }),
    } as unknown as Executor;

    const rig = await startServer({ db: fakeDb });
    const client = await connectClient(rig, {
      origin: APP_URL,
      cookie: `${ACCESS_COOKIE_NAME}=${token}`,
    });
    expect(client.connected).toBe(true);

    const closedPromise = new Promise<void>((resolve) => {
      client.once('disconnect', () => {
        resolve();
      });
    });
    await rig.handle.close();
    await closedPromise;
    expect(client.connected).toBe(false);
  });
});
