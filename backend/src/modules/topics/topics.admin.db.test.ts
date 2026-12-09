import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { CACHE_KEYS, courseLecturesCacheKey } from '../../core/cache/keys.js';
import { lectures, questions } from '../../core/db/schema/content.js';
import { adminTopicListResponseSchema, adminTopicResponseSchema } from './topics.admin.schema.js';

const t = useTestDb();

type Verb = 'get' | 'post' | 'patch' | 'delete';
const hit = (app: Parameters<typeof request>[0], method: Verb, url: string) =>
  request(app)[method](url);

const topic = (overrides: Record<string, unknown> = {}) => ({
  id: 'huquq_asoslari',
  sort: 20,
  icon: 'scale',
  name: { uz: 'Huquq asoslari' },
  description: { uz: 'Tavsif' },
  ...overrides,
});

describe('admin topics (postgres)', () => {
  it('guards routes: 401, 403 role, 403 origin', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    expect((await request(rig.app).get('/api/admin/topics')).status).toBe(401);
    expect(
      (await request(rig.app).get('/api/admin/topics').set('Cookie', rig.userCookie)).status,
    ).toBe(403);
    const noOrigin = await request(rig.app)
      .post('/api/admin/topics')
      .set('Cookie', rig.adminCookie)
      .send(topic());
    expect(noOrigin.status).toBe(403);
    expect(await auditCount(t.db)).toBe(0);
  });

  it('creates, patches and deletes with one audit row per write', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    const api = (method: 'get' | 'post' | 'patch' | 'delete', path = '') =>
      hit(rig.app, method, `/api/admin/topics${path}`)
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN);
    rig.redis.values.set(CACHE_KEYS.topicsList, '{}');
    rig.redis.values.set(courseLecturesCacheKey('huquq_asoslari'), '{}');
    rig.redis.values.set(CACHE_KEYS.lecturesAll, '{}');
    rig.redis.values.set(CACHE_KEYS.videosAll, '{}');

    const xss = '<script>alert(1)</script>';
    const created = await api('post').send(topic({ name: { uz: xss } }));
    expect(created.status).toBe(201);
    expect(adminTopicResponseSchema.parse(created.body).topic.name.uz).toBe(xss);
    expect(rig.redis.values.has(CACHE_KEYS.topicsList)).toBe(false);
    expect(rig.redis.values.has(courseLecturesCacheKey('huquq_asoslari'))).toBe(false);
    expect(rig.redis.values.has(CACHE_KEYS.lecturesAll)).toBe(false);
    expect(rig.redis.values.has(CACHE_KEYS.videosAll)).toBe(false);
    expect(rig.revalidator.revalidateTags).toHaveBeenLastCalledWith(['topics']);
    expect(await auditCount(t.db)).toBe(1);

    expect((await api('post').send(topic())).status).toBe(409);
    expect(await auditCount(t.db)).toBe(1);

    const patched = await api('patch', '/huquq_asoslari').send({ sort: 5, icon: 'book-open' });
    expect(patched.status).toBe(200);
    expect(adminTopicResponseSchema.parse(patched.body).topic).toMatchObject({
      sort: 5,
      icon: 'book-open',
      name: { uz: xss },
    });
    expect(await auditCount(t.db)).toBe(2);
    expect((await api('patch', '/missing_topic').send({ sort: 1 })).status).toBe(404);
    expect((await api('get', '/missing_topic')).status).toBe(404);
    expect((await api('delete', '/missing_topic')).status).toBe(404);

    const list = adminTopicListResponseSchema.parse((await api('get')).body);
    expect(list.items.map((item) => item.id)).toEqual(['huquq_asoslari']);

    expect((await api('delete', '/huquq_asoslari')).status).toBe(200);
    expect((await api('get', '/huquq_asoslari')).status).toBe(404);
    expect(await auditCount(t.db)).toBe(3);
  });

  it('rejects invalid input with 422', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    const send = (method: 'post' | 'patch', path: string, body: object) =>
      hit(rig.app, method, `/api/admin/topics${path}`)
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN)
        .send(body);
    for (const body of [
      topic({ id: 'Bad Id' }),
      topic({ id: 'a'.repeat(41) }),
      topic({ sort: 0 }),
      topic({ sort: 1.5 }),
      topic({ icon: 'Not Kebab' }),
      topic({ name: {} }),
      topic({ name: { uz: 'x'.repeat(201) } }),
      topic({ extra: true }),
      topic({ description: undefined }),
    ]) {
      const res = await send('post', '', body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
    await send('post', '', topic());
    expect((await send('patch', '/huquq_asoslari', {})).status).toBe(422);
    expect((await send('patch', '/huquq_asoslari', { id: 'x' })).status).toBe(422);
    expect((await send('patch', '/huquq_asoslari', { name: { ru: 'x' } })).status).toBe(422);
    expect(await auditCount(t.db)).toBe(1);
  });

  it('refuses to delete a topic that still has questions or lectures', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    const create = (id: string) =>
      request(rig.app)
        .post('/api/admin/topics')
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN)
        .send(topic({ id }));
    const remove = (id: string) =>
      request(rig.app)
        .delete(`/api/admin/topics/${id}`)
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN);
    await create('with_question');
    await create('with_lecture');
    await t.db.insert(questions).values({
      id: 'q1',
      topicId: 'with_question',
      type: 'open',
      bank: 'practice',
      text: { uz: 'Q' },
      acceptedAnswers: ['a'],
      deletedAt: new Date(),
    });
    await t.db
      .insert(lectures)
      .values({ topicId: 'with_lecture', position: 1, heading: { uz: 'H' }, body: { uz: 'B' } });
    const before = await auditCount(t.db);

    expect((await remove('with_question')).status).toBe(409);
    expect((await remove('with_lecture')).status).toBe(409);
    expect(await auditCount(t.db)).toBe(before);

    const listed = await request(rig.app).get('/api/admin/topics').set('Cookie', rig.adminCookie);
    const items = adminTopicListResponseSchema.parse(listed.body).items;
    expect(items.find((item) => item.id === 'with_lecture')?.lectureCount).toBe(1);
  });
});
