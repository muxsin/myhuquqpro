import { count } from 'drizzle-orm';
import { vi } from 'vitest';
import { signAccessToken } from '../../src/core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
} from '../../src/core/config/constants.js';
import type { Database, DbHandle } from '../../src/core/db/client.js';
import { auditLog } from '../../src/core/db/schema/audit.js';
import { FakeRedisClient, fakeRedisHandle } from './fake-redis.js';
import { insertUser } from './db-fixtures.js';
import { buildTestApp } from './test-app.js';

export const ORIGIN = DEFAULT_APP_URL;

async function cookieFor(userId: string, role: 'admin' | 'user'): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

export async function buildAdminRig(db: Database, handle: DbHandle) {
  const admin = await insertUser(db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
  const user = await insertUser(db, { email: 'user@myhuquqpro.uz', role: 'user' });
  const redis = new FakeRedisClient();
  const revalidator = { revalidateTags: vi.fn().mockResolvedValue(undefined) };
  const { app } = buildTestApp({
    db: handle,
    redis: fakeRedisHandle(redis, true),
    revalidator,
  });
  return {
    app,
    admin,
    redis,
    revalidator,
    adminCookie: await cookieFor(admin.id, 'admin'),
    userCookie: await cookieFor(user.id, 'user'),
  };
}

export async function auditCount(db: Database): Promise<number> {
  const [row] = await db.select({ value: count() }).from(auditLog);
  return row?.value ?? 0;
}
