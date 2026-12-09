import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { eq } from 'drizzle-orm';
import { io as createClient } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
} from '../../core/config/constants.js';
import { SOCKET_IO_PATH } from '../../core/config/duels.js';
import { users } from '../../core/db/schema/accounts.js';
import { createSocketServer } from '../../core/realtime/socket-server.js';
import type { SocketServerHandle } from '../../core/realtime/socket-server.js';
import { createUsersAdminService } from './users.admin.service.js';

const t = useTestDb();

async function cookieFor(userId: string, role: 'admin' | 'user') {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

type Rig = { http: Server; sockets: SocketServerHandle; baseUrl: string; clients: ClientSocket[] };
const rigs: Rig[] = [];

afterEach(async () => {
  for (const rig of rigs.splice(0)) {
    for (const client of rig.clients) client.disconnect();
    await rig.sockets.close();
    await new Promise<void>((resolve) => {
      rig.http.close(() => {
        resolve();
      });
    });
  }
});

async function startRealtime(): Promise<Rig> {
  const http = createServer();
  const sockets = createSocketServer({
    httpServer: http,
    env: { APP_URL: DEFAULT_APP_URL, JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET, TRUST_PROXY: 0 },
    redis: null,
    logger: captureLogger().logger,
    db: t.db,
  });
  await new Promise<void>((resolve) => {
    http.listen(0, '127.0.0.1', resolve);
  });
  const { port } = http.address() as AddressInfo;
  const rig = { http, sockets, baseUrl: `http://127.0.0.1:${port}`, clients: [] };
  rigs.push(rig);
  return rig;
}

function connect(rig: Rig, cookie: string): Promise<ClientSocket> {
  const client = createClient(rig.baseUrl, {
    path: SOCKET_IO_PATH,
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: { origin: DEFAULT_APP_URL, cookie },
  });
  rig.clients.push(client);
  return new Promise((resolve, reject) => {
    client.once('connect', () => {
      resolve(client);
    });
    client.once('connect_error', reject);
  });
}

function disconnectReason(client: ClientSocket): Promise<string> {
  return new Promise((resolve) => {
    client.once('disconnect', (reason) => {
      resolve(reason);
    });
  });
}

function blockPost(app: Parameters<typeof request>[0], userId: string, cookie: string) {
  return request(app)
    .post(`/api/admin/users/${userId}/block`)
    .set('Cookie', cookie)
    .set('Origin', DEFAULT_APP_URL);
}

describe('blocking a user drops their live sockets (postgres)', () => {
  it('disconnects every socket of the blocked user after commit and refuses reconnects', async () => {
    const admin = await insertUser(t.db, { email: 'admin@x.uz', role: 'admin' });
    const target = await insertUser(t.db, { email: 'target@x.uz' });
    const other = await insertUser(t.db, { email: 'other@x.uz' });
    const rig = await startRealtime();
    const blockedAtSeenByHook: (Date | null)[] = [];
    const { app } = buildTestApp({
      db: t.handle,
      onUserBlocked: async (userId) => {
        const [row] = await t.db.select().from(users).where(eq(users.id, userId));
        blockedAtSeenByHook.push(row?.blockedAt ?? null);
        rig.sockets.disconnectUser(userId);
      },
    });

    const targetCookie = await cookieFor(target.id, 'user');
    const first = await connect(rig, targetCookie);
    const second = await connect(rig, targetCookie);
    const bystander = await connect(rig, await cookieFor(other.id, 'user'));
    const closed = Promise.all([disconnectReason(first), disconnectReason(second)]);

    const res = await blockPost(app, target.id, await cookieFor(admin.id, 'admin'));
    expect(res.status).toBe(200);
    expect(await closed).toEqual(['io server disconnect', 'io server disconnect']);
    expect(blockedAtSeenByHook).toHaveLength(1);
    expect(blockedAtSeenByHook[0]).toBeInstanceOf(Date);
    expect(bystander.connected).toBe(true);
    expect(rig.sockets.io.of('/').sockets.size).toBe(1);

    await expect(connect(rig, targetCookie)).rejects.toMatchObject({
      data: { code: 'UNAUTHORIZED' },
    });
    expect(rig.sockets.disconnectUser(target.id)).toBe(0);
  });

  it('does not call the hook when the block is refused or rolled back', async () => {
    const admin = await insertUser(t.db, { email: 'admin@x.uz', role: 'admin' });
    const owner = await insertUser(t.db, { email: 'o@x.uz', role: 'admin', isOwner: true });
    const blocked = await insertUser(t.db, { email: 'b@x.uz', blockedAt: new Date() });
    const target = await insertUser(t.db, { email: 'target@x.uz' });
    const calls: string[] = [];
    const { app } = buildTestApp({
      db: t.handle,
      onUserBlocked: (userId) => {
        calls.push(userId);
      },
    });
    const cookie = await cookieFor(admin.id, 'admin');

    expect((await blockPost(app, admin.id, cookie)).status).toBe(403);
    expect((await blockPost(app, owner.id, cookie)).status).toBe(403);
    expect((await blockPost(app, blocked.id, cookie)).status).toBe(409);
    expect((await blockPost(app, '019a0000-0000-7000-8000-0000000000ff', cookie)).status).toBe(404);
    const unblock = await request(app)
      .post(`/api/admin/users/${blocked.id}/unblock`)
      .set('Cookie', cookie)
      .set('Origin', DEFAULT_APP_URL);
    expect(unblock.status).toBe(200);

    const service = createUsersAdminService({
      db: t.db,
      onBeforeCommit: () => Promise.reject(new Error('boom')),
      onUserBlocked: (userId) => {
        calls.push(userId);
      },
    });
    await expect(service.block(target.id, { actorId: admin.id, ip: null })).rejects.toThrow('boom');
    expect(calls).toEqual([]);

    const results = await Promise.all(
      Array.from({ length: 4 }, () => blockPost(app, target.id, cookie)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    expect(calls).toEqual([target.id]);
  });

  it('keeps the committed block and logs when the disconnect hook throws', async () => {
    const admin = await insertUser(t.db, { email: 'admin@x.uz', role: 'admin' });
    const target = await insertUser(t.db, { email: 'target@x.uz' });
    const { app, lines } = buildTestApp({
      db: t.handle,
      onUserBlocked: () => {
        throw new Error('socket layer down');
      },
    });

    const res = await blockPost(app, target.id, await cookieFor(admin.id, 'admin'));
    expect(res.status).toBe(200);
    const [row] = await t.db.select().from(users).where(eq(users.id, target.id));
    expect(row?.blockedAt).not.toBeNull();
    expect(
      lines.some(
        (line) =>
          line.level === LEVEL.error &&
          line.msg === 'blocked user disconnect failed' &&
          line['userId'] === target.id,
      ),
    ).toBe(true);
  });
});
