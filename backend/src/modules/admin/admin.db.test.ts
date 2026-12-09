import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { writeAudit } from '../../core/audit/write-audit.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
} from '../../core/config/constants.js';
import { auditLog } from '../../core/db/schema/audit.js';
import { auditLogResponseSchema } from './audit-log.schema.js';

const t = useTestDb();

async function cookieFor(userId: string, role: 'admin' | 'user') {
  const token = await signAccessToken(
    { sub: userId, role },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

const ARTICLE_ID = '019a0000-0000-7000-8000-000000000001';

describe('admin router (postgres)', () => {
  it('rejects guests with 401 and normal users with 403', async () => {
    const user = await insertUser(t.db, { email: 'user@myhuquqpro.uz' });
    const { app } = buildTestApp({ db: t.handle });
    const userCookie = await cookieFor(user.id, 'user');

    for (const path of ['/api/admin/audit-log', '/api/admin/articles']) {
      expect((await request(app).get(path)).status).toBe(401);
      const res = await request(app).get(path).set('Cookie', userCookie);
      expect(res.status).toBe(403);
      expect(errorBody(res).error.code).toBe('FORBIDDEN');
    }

    const guestWrite = await request(app)
      .post('/api/admin/articles')
      .set('Origin', DEFAULT_APP_URL)
      .send({});
    expect(guestWrite.status).toBe(401);
    const userWrite = await request(app)
      .post(`/api/admin/articles/${ARTICLE_ID}/publish`)
      .set('Cookie', userCookie)
      .set('Origin', DEFAULT_APP_URL);
    expect(userWrite.status).toBe(403);
  });

  it('rejects admin writes with missing, null or foreign Origin and allows reads without it', async () => {
    const admin = await insertUser(t.db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
    const cookie = await cookieFor(admin.id, 'admin');
    const { app } = buildTestApp({ db: t.handle });

    for (const origin of [undefined, 'null', 'https://evil.example', 'not a url']) {
      const req = request(app)
        .post(`/api/admin/articles/${ARTICLE_ID}/publish`)
        .set('Cookie', cookie);
      if (origin !== undefined) req.set('Origin', origin);
      const res = await req;
      expect(res.status).toBe(403);
    }

    const read = await request(app).get('/api/admin/audit-log').set('Cookie', cookie);
    expect(read.status).toBe(200);
    expect(read.headers['cache-control']).toBe('no-store');
  });

  it('answers 404 for unknown admin paths', async () => {
    const admin = await insertUser(t.db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
    const cookie = await cookieFor(admin.id, 'admin');
    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/admin/nope').set('Cookie', cookie);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/admin/audit-log (postgres)', () => {
  it('returns 422 for bad queries', async () => {
    const admin = await insertUser(t.db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
    const cookie = await cookieFor(admin.id, 'admin');
    const { app } = buildTestApp({ db: t.handle });

    const queries = [
      'actorId=not-a-uuid',
      'from=yesterday',
      'to=2026-13-40',
      'from=2026-02-01T00:00:00Z&to=2026-01-01T00:00:00Z',
      'cursor=%25%25%25',
      `cursor=${Buffer.from('{"ts":"x","id":"y"}').toString('base64url')}`,
      `entity=${'a'.repeat(65)}`,
      'action=',
      `cursor=${'a'.repeat(201)}`,
    ];
    for (const query of queries) {
      const res = await request(app).get(`/api/admin/audit-log?${query}`).set('Cookie', cookie);
      expect(res.status, query).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('pages with a keyset cursor, 50 per page, newest first, without gaps or duplicates', async () => {
    const admin = await insertUser(t.db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
    const cookie = await cookieFor(admin.id, 'admin');
    const { app } = buildTestApp({ db: t.handle });

    await t.db.transaction(async (tx) => {
      for (let i = 0; i < 120; i += 1) {
        await writeAudit(tx, {
          actorId: admin.id,
          action: i % 2 === 0 ? 'create' : 'update',
          entity: 'article',
          entityId: `a-${i}`,
          before: { n: i },
          after: { n: i + 1 },
          ip: '127.0.0.1',
        });
      }
    });

    const seen: string[] = [];
    let cursor: string | null = null;
    const sizes: number[] = [];
    do {
      const url: string = cursor
        ? `/api/admin/audit-log?cursor=${encodeURIComponent(cursor)}`
        : '/api/admin/audit-log';
      const res = await request(app).get(url).set('Cookie', cookie);
      expect(res.status).toBe(200);
      const body = auditLogResponseSchema.parse(res.body);
      sizes.push(body.items.length);
      seen.push(...body.items.map((item) => item.id));
      cursor = body.nextCursor;
    } while (cursor);

    expect(sizes).toEqual([50, 50, 20]);
    expect(new Set(seen).size).toBe(120);

    const rows = await t.db.select().from(auditLog);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = seen.map((id) => byId.get(id)!);
    for (let i = 1; i < ordered.length; i += 1) {
      const a = ordered[i - 1]!;
      const b = ordered[i]!;
      expect(
        a.createdAt.getTime() > b.createdAt.getTime() ||
          (a.createdAt.getTime() === b.createdAt.getTime() && a.id > b.id),
      ).toBe(true);
    }
  });

  it('pages correctly when rows share a timestamp at microsecond precision', async () => {
    const admin = await insertUser(t.db, { email: 'admin@myhuquqpro.uz', role: 'admin' });
    const cookie = await cookieFor(admin.id, 'admin');
    const { app } = buildTestApp({ db: t.handle });

    await t.db.insert(auditLog).values(
      Array.from({ length: 60 }, (_, i) => ({
        actorId: admin.id,
        action: 'update',
        entity: 'topic',
        entityId: `t-${i}`,
        createdAt: new Date('2026-03-01T10:00:00.000Z'),
      })),
    );

    const first = auditLogResponseSchema.parse(
      (await request(app).get('/api/admin/audit-log').set('Cookie', cookie)).body,
    );
    expect(first.items).toHaveLength(50);
    const second = auditLogResponseSchema.parse(
      (
        await request(app)
          .get(`/api/admin/audit-log?cursor=${encodeURIComponent(first.nextCursor ?? '')}`)
          .set('Cookie', cookie)
      ).body,
    );
    expect(second.items).toHaveLength(10);
    expect(second.nextCursor).toBeNull();
    const ids = [...first.items, ...second.items].map((i) => i.id);
    expect(new Set(ids).size).toBe(60);
  });

  it('filters by actor, entity, action and date range and returns actor name', async () => {
    const admin = await insertUser(t.db, {
      name: 'Admin One',
      email: 'admin@myhuquqpro.uz',
      role: 'admin',
    });
    const other = await insertUser(t.db, {
      name: 'Other',
      email: 'o@myhuquqpro.uz',
      role: 'admin',
    });
    const cookie = await cookieFor(admin.id, 'admin');
    const { app } = buildTestApp({ db: t.handle });

    await t.db.insert(auditLog).values([
      {
        actorId: admin.id,
        action: 'create',
        entity: 'article',
        entityId: '1',
        createdAt: new Date('2026-01-10T00:00:00.000Z'),
      },
      {
        actorId: admin.id,
        action: 'update',
        entity: 'topic',
        entityId: '2',
        createdAt: new Date('2026-02-10T00:00:00.000Z'),
      },
      {
        actorId: other.id,
        action: 'update',
        entity: 'article',
        entityId: '3',
        createdAt: new Date('2026-03-10T00:00:00.000Z'),
      },
    ]);

    const get = async (query: string) =>
      auditLogResponseSchema.parse(
        (await request(app).get(`/api/admin/audit-log?${query}`).set('Cookie', cookie)).body,
      );

    expect((await get(`actorId=${other.id}`)).items.map((i) => i.entityId)).toEqual(['3']);
    expect((await get('entity=article')).items.map((i) => i.entityId)).toEqual(['3', '1']);
    expect((await get('action=update')).items.map((i) => i.entityId)).toEqual(['3', '2']);
    expect(
      (await get('from=2026-02-01T00:00:00Z&to=2026-02-28T00:00:00Z')).items.map((i) => i.entityId),
    ).toEqual(['2']);
    const filtered = await get('entity=topic');
    expect(filtered.items[0]?.actorName).toBe('Admin One');
    expect((await get("entity=' OR 1=1 --")).items).toEqual([]);
  });
});
