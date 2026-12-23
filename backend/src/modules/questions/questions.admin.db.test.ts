import { and, count, eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { useTestDb } from '../../../tests/setup/db.js';
import {
  CACHE_KEYS,
  CACHE_PREFIXES,
  questionIdsCacheKey,
  questionTopicsCacheKey,
} from '../../core/cache/keys.js';
import { auditLog } from '../../core/db/schema/audit.js';
import { questions, scenarioSets } from '../../core/db/schema/content.js';
import {
  adminQuestionListResponseSchema,
  adminQuestionResponseSchema,
} from './questions.schema.js';

const t = useTestDb();

type Verb = 'get' | 'post' | 'patch' | 'delete';
const hit = (app: Parameters<typeof request>[0], method: Verb, url: string) =>
  request(app)[method](url);

const mcq = (overrides: Record<string, unknown> = {}) => ({
  id: 'p_test_1',
  topicId: 'mehnat',
  type: 'mcq',
  bank: 'practice',
  text: { uz: 'Savol?' },
  options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
  correctIndex: 1,
  ...overrides,
});

const open = (overrides: Record<string, unknown> = {}) => ({
  id: 'o_test_1',
  topicId: 'mehnat',
  type: 'open',
  bank: 'cert_open',
  text: { uz: 'Ochiq savol?' },
  acceptedAnswers: ['javob'],
  displayAnswer: { uz: 'Javob' },
  ...overrides,
});

async function setup() {
  await insertTopic(t.db, { id: 'mehnat', sort: 1 });
  await t.db.insert(scenarioSets).values({ id: 'c_y2_1', topicId: 'mehnat' });
  return buildAdminRig(t.db, t.handle);
}

describe('admin questions crud (postgres)', () => {
  it('guards every route: 401 guest, 403 user, 403 bad origin', async () => {
    const rig = await setup();
    expect((await request(rig.app).get('/api/admin/questions')).status).toBe(401);
    const asUser = await request(rig.app).get('/api/admin/questions').set('Cookie', rig.userCookie);
    expect(asUser.status).toBe(403);
    const noOrigin = await request(rig.app)
      .post('/api/admin/questions')
      .set('Cookie', rig.adminCookie)
      .send(mcq());
    expect(noOrigin.status).toBe(403);
    const badOrigin = await request(rig.app)
      .post('/api/admin/questions/import')
      .set('Cookie', rig.adminCookie)
      .set('Origin', 'https://evil.example')
      .send({ items: [] });
    expect(badOrigin.status).toBe(403);
    expect(await auditCount(t.db)).toBe(0);
  });

  it('creates, reads, lists, updates and soft-deletes with one audit row per write', async () => {
    const rig = await setup();
    const api = (method: 'get' | 'post' | 'patch' | 'delete', path: string) =>
      hit(rig.app, method, `/api/admin/questions${path}`)
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN);
    rig.redis.values.set(`${CACHE_PREFIXES.examPool}y1`, '[]');
    rig.redis.values.set(questionIdsCacheKey('mehnat', 'practice'), '[]');
    rig.redis.values.set(questionTopicsCacheKey('practice'), '[]');
    rig.redis.values.set(CACHE_KEYS.topicsList, '{}');

    const xss = '<script>alert(1)</script>';
    const created = await api('post', '').send(mcq({ text: { uz: xss } }));
    expect(created.status).toBe(201);
    const dto = adminQuestionResponseSchema.parse(created.body).question;
    expect(dto.text.uz).toBe(xss);
    expect(dto.readOnly).toBe(false);
    expect(await auditCount(t.db)).toBe(1);
    expect(rig.redis.values.size).toBe(0);
    expect(rig.revalidator.revalidateTags).toHaveBeenLastCalledWith(['topics']);

    const generated = await api('post', '').send(open({ id: undefined }));
    expect(generated.status).toBe(201);
    expect(adminQuestionResponseSchema.parse(generated.body).question.id).toMatch(/^q_/);

    expect((await api('post', '').send(mcq())).status).toBe(409);
    expect(await auditCount(t.db)).toBe(2);

    const got = await api('get', '/p_test_1');
    expect(got.status).toBe(200);
    expect((await api('get', '/missing')).status).toBe(404);

    const list = adminQuestionListResponseSchema.parse(
      (await api('get', '?topic=mehnat&bank=practice&type=mcq&active=true&q=script')).body,
    );
    expect(list.total).toBe(1);
    expect(adminQuestionListResponseSchema.parse((await api('get', '?q=%25%25')).body).total).toBe(
      0,
    );
    expect((await api('get', '?size=51')).status).toBe(422);
    expect((await api('get', '?q=a')).status).toBe(422);
    expect((await api('get', '?bank=nope')).status).toBe(422);

    const patched = await api('patch', '/p_test_1').send({
      text: { uz: 'Yangi' },
      isActive: false,
    });
    expect(patched.status).toBe(200);
    expect(adminQuestionResponseSchema.parse(patched.body).question.isActive).toBe(false);
    expect(await auditCount(t.db)).toBe(3);
    expect((await api('patch', '/missing').send({ isActive: true })).status).toBe(404);

    const toOpen = await api('patch', '/p_test_1').send({
      type: 'open',
      options: null,
      correctIndex: null,
      acceptedAnswers: ['x'],
      displayAnswer: { uz: 'X' },
    });
    expect(toOpen.status).toBe(200);

    const del = await api('delete', '/p_test_1');
    expect(del.status).toBe(200);
    expect((await api('get', '/p_test_1')).status).toBe(404);
    expect((await api('delete', '/p_test_1')).status).toBe(404);
    const [row] = await t.db.select().from(questions).where(eq(questions.id, 'p_test_1'));
    expect(row?.deletedAt).not.toBeNull();
    expect(await auditCount(t.db)).toBe(5);
    const [deleteAudit] = await t.db
      .select({ n: count() })
      .from(auditLog)
      .where(and(eq(auditLog.action, 'question.delete'), eq(auditLog.entityId, 'p_test_1')));
    expect(deleteAudit?.n).toBe(1);
  });

  it('rejects invalid input with 422 and writes nothing', async () => {
    const rig = await setup();
    const post = (body: unknown) =>
      request(rig.app)
        .post('/api/admin/questions')
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN)
        .send(body as object);
    const bodies = [
      mcq({ options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }] }),
      mcq({ correctIndex: 4 }),
      mcq({ acceptedAnswers: ['a'] }),
      mcq({ extra: 1 }),
      mcq({ text: { uz: '' } }),
      mcq({ text: { uz: 'x'.repeat(5001) } }),
      mcq({ bank: 'legal_en' }),
      mcq({ id: 'le_hack' }),
      mcq({ id: 'bad id' }),
      mcq({ topicId: 'nope' }),
      mcq({ bank: 'cert_y2' }),
      mcq({ bank: 'cert_y2', scenarioSetId: 'missing', scenarioText: { uz: 'S' } }),
      open({ acceptedAnswers: [] }),
      open({ displayAnswer: { ru: 'x' } }),
      open({ options: mcq().options }),
      { type: 'other' },
    ];
    for (const body of bodies) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }
    const ok = await post(
      mcq({ id: 'y2_1', bank: 'cert_y2', scenarioSetId: 'c_y2_1', scenarioText: { uz: 'S' } }),
    );
    expect(ok.status).toBe(201);
    expect(await auditCount(t.db)).toBe(1);

    const patch = (body: object) =>
      request(rig.app)
        .patch('/api/admin/questions/y2_1')
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN)
        .send(body);
    expect((await patch({})).status).toBe(422);
    expect((await patch({ id: 'other' })).status).toBe(422);
    expect((await patch({ scenarioText: null })).status).toBe(422);
    expect((await patch({ type: 'open' })).status).toBe(422);
    expect((await patch({ topicId: 'nope' })).status).toBe(422);
    expect(await auditCount(t.db)).toBe(1);
  });

  it('keeps legal_en read-only', async () => {
    const rig = await setup();
    await t.db.insert(questions).values({
      id: 'le_1',
      topicId: 'mehnat',
      type: 'mcq',
      bank: 'legal_en',
      text: { uz: 'Q' },
      options: mcq().options,
      correctIndex: 0,
    });
    const send = (method: 'patch' | 'delete') =>
      hit(rig.app, method, '/api/admin/questions/le_1')
        .set('Cookie', rig.adminCookie)
        .set('Origin', ORIGIN)
        .send(method === 'patch' ? { isActive: false } : undefined);
    expect((await send('patch')).status).toBe(409);
    expect((await send('delete')).status).toBe(409);
    const got = await request(rig.app)
      .get('/api/admin/questions/le_1')
      .set('Cookie', rig.adminCookie);
    expect(adminQuestionResponseSchema.parse(got.body).question.readOnly).toBe(true);
    expect(await auditCount(t.db)).toBe(0);
  });
});
