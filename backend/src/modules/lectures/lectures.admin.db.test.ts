import { asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { LECTURES_ALL_CACHE_KEY, LECTURES_CACHE_PREFIX } from '../../core/config/constants.js';
import { lectures } from '../../core/db/schema/content.js';
import { adminLectureListResponseSchema, adminLectureResponseSchema } from './lectures.schema.js';

const t = useTestDb();

type Verb = 'get' | 'post' | 'patch' | 'delete';
const hit = (app: Parameters<typeof request>[0], method: Verb, url: string) =>
  request(app)[method](url);

const lecture = (overrides: Record<string, unknown> = {}) => ({
  topicId: 'mehnat',
  heading: { uz: 'Sarlavha' },
  body: { uz: 'Matn' },
  ...overrides,
});

async function setup() {
  await insertTopic(t.db, { id: 'mehnat', sort: 1 });
  await insertTopic(t.db, { id: 'oila', sort: 2 });
  const rig = await buildAdminRig(t.db, t.handle);
  const api = (method: 'get' | 'post' | 'patch' | 'delete', path = '') =>
    hit(rig.app, method, `/api/admin/lectures${path}`)
      .set('Cookie', rig.adminCookie)
      .set('Origin', ORIGIN);
  return { ...rig, api };
}

describe('admin lectures (postgres)', () => {
  it('guards routes: 401, 403 role, 403 origin', async () => {
    const rig = await setup();
    expect((await request(rig.app).get('/api/admin/lectures')).status).toBe(401);
    expect(
      (await request(rig.app).get('/api/admin/lectures').set('Cookie', rig.userCookie)).status,
    ).toBe(403);
    const noOrigin = await request(rig.app)
      .post('/api/admin/lectures/reorder')
      .set('Cookie', rig.adminCookie)
      .send({ topicId: 'mehnat', ids: [] });
    expect(noOrigin.status).toBe(403);
    expect(await auditCount(t.db)).toBe(0);
  });

  it('creates, updates, deletes and caches are invalidated, one audit row each', async () => {
    const rig = await setup();
    rig.redis.values.set(LECTURES_ALL_CACHE_KEY, '{}');
    rig.redis.values.set(`${LECTURES_CACHE_PREFIX}mehnat`, '{}');

    const xss = '<img src=x onerror=alert(1)>';
    const first = await rig.api('post').send(lecture({ body: { uz: xss } }));
    expect(first.status).toBe(201);
    const created = adminLectureResponseSchema.parse(first.body).lecture;
    expect(created.position).toBe(1);
    expect(created.body.uz).toBe(xss);
    expect(rig.redis.values.size).toBe(0);
    expect(rig.revalidator.revalidateTags).toHaveBeenLastCalledWith(['lectures']);
    const second = await rig.api('post').send(lecture());
    expect(adminLectureResponseSchema.parse(second.body).lecture.position).toBe(2);
    expect(await auditCount(t.db)).toBe(2);

    expect((await rig.api('get', `/${created.id}`)).status).toBe(200);
    const patched = await rig.api('patch', `/${created.id}`).send({ heading: { uz: 'Yangi' } });
    expect(adminLectureResponseSchema.parse(patched.body).lecture.heading.uz).toBe('Yangi');
    expect(await auditCount(t.db)).toBe(3);

    const list = adminLectureListResponseSchema.parse(
      (await rig.api('get', '?topic=mehnat&size=1&page=2')).body,
    );
    expect(list).toMatchObject({ total: 2, page: 2, size: 1 });

    const missing = '0198a1d2-0000-7000-8000-000000000000';
    expect((await rig.api('get', `/${missing}`)).status).toBe(404);
    expect((await rig.api('patch', `/${missing}`).send({ body: { uz: 'x' } })).status).toBe(404);
    expect((await rig.api('delete', `/${missing}`)).status).toBe(404);
    expect((await rig.api('delete', `/${created.id}`)).status).toBe(200);
    expect((await rig.api('get', `/${created.id}`)).status).toBe(404);
    expect(await auditCount(t.db)).toBe(4);
  });

  it('rejects invalid input with 422', async () => {
    const rig = await setup();
    for (const body of [
      lecture({ topicId: 'nope' }),
      lecture({ topicId: 'Bad Id' }),
      lecture({ heading: { uz: '' } }),
      lecture({ heading: { uz: 'x'.repeat(301) } }),
      lecture({ body: undefined }),
      lecture({ position: 3 }),
    ]) {
      const res = await rig.api('post').send(body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
    const ok = await rig.api('post').send(lecture());
    const { id } = adminLectureResponseSchema.parse(ok.body).lecture;
    expect((await rig.api('patch', `/${id}`).send({})).status).toBe(422);
    expect((await rig.api('patch', `/${id}`).send({ topicId: 'oila' })).status).toBe(422);
    expect((await rig.api('get', '/not-a-uuid')).status).toBe(422);
    expect((await rig.api('get', '?size=51')).status).toBe(422);
    expect(await auditCount(t.db)).toBe(1);
  });

  it('reorders per topic and rejects incomplete, duplicate or foreign ids', async () => {
    const rig = await setup();
    const ids: string[] = [];
    for (const topicId of ['mehnat', 'mehnat', 'mehnat', 'oila']) {
      const res = await rig.api('post').send(lecture({ topicId }));
      ids.push(adminLectureResponseSchema.parse(res.body).lecture.id);
    }
    const [a, b, c, other] = ids as [string, string, string, string];
    const before = await auditCount(t.db);

    for (const body of [
      { topicId: 'mehnat', ids: [a, b] },
      { topicId: 'mehnat', ids: [a, a, b] },
      { topicId: 'mehnat', ids: [a, b, other] },
      { topicId: 'mehnat', ids: [] },
      { topicId: 'mehnat', ids: ['x'] },
      { topicId: 'mehnat', ids: [a, b, c], extra: 1 },
    ]) {
      expect((await rig.api('post', '/reorder').send(body)).status, JSON.stringify(body)).toBe(422);
    }
    expect((await rig.api('post', '/reorder').send({ topicId: 'no_topic', ids: [a] })).status).toBe(
      404,
    );
    expect(await auditCount(t.db)).toBe(before);

    const res = await rig.api('post', '/reorder').send({ topicId: 'mehnat', ids: [c, a, b] });
    expect(res.status).toBe(200);
    expect(await auditCount(t.db)).toBe(before + 1);
    const rows = await t.db
      .select({ id: lectures.id, position: lectures.position })
      .from(lectures)
      .where(eq(lectures.topicId, 'mehnat'))
      .orderBy(asc(lectures.position));
    expect(rows.map((row) => row.id)).toEqual([c, a, b]);
    expect(rows.map((row) => row.position)).toEqual([1, 2, 3]);
  });
});
