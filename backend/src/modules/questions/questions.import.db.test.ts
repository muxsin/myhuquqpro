import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { seedContent } from '../../../seed/seed-content.js';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { questions } from '../../core/db/schema/content.js';
import { importQuestionsResponseSchema, questionExportResponseSchema } from './questions.schema.js';
import type { QuestionItem } from './questions.schema.js';

const t = useTestDb();

type Verb = 'get' | 'post' | 'patch' | 'delete';
const hit = (app: Parameters<typeof request>[0], method: Verb, url: string) =>
  request(app)[method](url);
const SEEDED_BANK_SIZE = 876;

async function setup() {
  await seedContent(t.db);
  const rig = await buildAdminRig(t.db, t.handle);
  const call = (method: 'get' | 'post', path: string) =>
    hit(rig.app, method, `/api/admin/questions${path}`)
      .set('Cookie', rig.adminCookie)
      .set('Origin', ORIGIN);
  const exportAll = async (query = '') => {
    const res = await call('get', `/export${query}`);
    expect(res.status).toBe(200);
    return questionExportResponseSchema.parse(res.body).items;
  };
  return { ...rig, call, exportAll };
}

describe('admin questions import and export (postgres)', () => {
  it('round-trips the full seeded bank: dry run has 0 errors and 0 creates, no audit', async () => {
    const rig = await setup();
    const exported = await rig.call('get', '/export');
    expect(exported.headers['content-disposition']).toContain('attachment');
    const items = questionExportResponseSchema.parse(exported.body).items;
    expect(items).toHaveLength(SEEDED_BANK_SIZE);
    expect(items.some((item) => item.bank === ('legal_en' as string))).toBe(false);

    const dry = await rig.call('post', '/import?dryRun=true').send({ items });
    expect(dry.status).toBe(200);
    expect(importQuestionsResponseSchema.parse(dry.body)).toEqual({
      create: 0,
      update: 0,
      unchanged: SEEDED_BANK_SIZE,
      errors: [],
      applied: false,
    });

    const real = await rig.call('post', '/import').send({ items });
    expect(real.status).toBe(200);
    expect(importQuestionsResponseSchema.parse(real.body).applied).toBe(true);
    expect(await auditCount(t.db)).toBe(0);
    expect(await rig.exportAll()).toEqual(items);

    const byTopic = await rig.exportAll(
      `?topic=${items[0]?.topicId ?? ''}&bank=${items[0]?.bank ?? ''}`,
    );
    expect(byTopic.length).toBeGreaterThan(0);
    expect(byTopic.length).toBeLessThan(SEEDED_BANK_SIZE);
    expect((await rig.call('get', '/export?bank=legal_en')).status).toBe(422);
  });

  it('applies creates and updates atomically with one audit row, and invalidates caches', async () => {
    const rig = await setup();
    const items = await rig.exportAll();
    const first = items[0]!;
    const changed: QuestionItem = { ...first, text: { uz: '<img src=x onerror=1>' } };
    const added: QuestionItem = { ...first, id: 'import_new_1' };
    const payload = { items: [changed, added, ...items.slice(1, 5)] };

    const dry = importQuestionsResponseSchema.parse(
      (await rig.call('post', '/import?dryRun=true').send(payload)).body,
    );
    expect(dry).toMatchObject({ create: 1, update: 1, unchanged: 4, applied: false });
    expect(await auditCount(t.db)).toBe(0);

    const res = await rig.call('post', '/import').send(payload);
    expect(res.status).toBe(200);
    expect(importQuestionsResponseSchema.parse(res.body)).toMatchObject({
      create: 1,
      update: 1,
      applied: true,
    });
    expect(await auditCount(t.db)).toBe(1);
    const [row] = await t.db.select().from(questions).where(eq(questions.id, first.id));
    expect(row?.text.uz).toBe('<img src=x onerror=1>');
    expect(rig.revalidator.revalidateTags).toHaveBeenCalledWith(['topics']);
  });

  it('writes nothing when any item is bad', async () => {
    const rig = await setup();
    const items = await rig.exportAll();
    const first = items[0]!;
    const second = items[1]!;
    const good: QuestionItem = { ...first, text: { uz: 'changed' } };
    const bad = [
      { ...second, topicId: 'no_such_topic' },
      { ...second, id: 'bad_scenario', scenarioSetId: 'c_y2_999' },
      { ...second, id: 'x1', options: null },
      { ...second, id: 'x2', unknown: true },
      { ...second, id: first.id },
      'not an object',
    ];
    const res = await rig.call('post', '/import').send({ items: [good, ...bad] });
    expect(res.status).toBe(422);
    const body = errorBody(res);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    const details = importQuestionsResponseSchema.parse(body.error.details);
    expect(details.applied).toBe(false);
    const paths = details.errors.map((e) => `${e.index}:${e.path}`);
    expect(paths).toContain('1:topicId');
    expect(paths).toContain('2:scenarioSetId');
    expect(paths).toContain('5:id');
    expect(paths.some((p) => p.startsWith('3:'))).toBe(true);
    expect(paths.some((p) => p.startsWith('6:'))).toBe(true);
    const [row] = await t.db.select().from(questions).where(eq(questions.id, first.id));
    expect(row?.text.uz).not.toBe('changed');
    expect(await auditCount(t.db)).toBe(0);

    const dup = await rig.call('post', '/import?dryRun=true').send({ items: [first, first] });
    expect(importQuestionsResponseSchema.parse(dup.body).errors).toEqual([
      expect.objectContaining({ index: 1, path: 'id' }),
    ]);
  });

  it('rejects oversized, malformed and abusive requests', async () => {
    const rig = await setup();
    const items = await rig.exportAll();
    const first = items[0]!;

    const tooMany = Array.from({ length: 2001 }, () => first);
    expect((await rig.call('post', '/import?dryRun=true').send({ items: tooMany })).status).toBe(
      422,
    );
    expect((await rig.call('post', '/import?dryRun=true').send({ items: first })).status).toBe(422);
    expect(
      (await rig.call('post', '/import?dryRun=true').send({ items: [], extra: 1 })).status,
    ).toBe(422);
    expect((await rig.call('post', '/import?dryRun=maybe').send({ items: [] })).status).toBe(422);
    const huge = await rig
      .call('post', '/import?dryRun=true')
      .send({ items: [{ ...first, text: { uz: 'x'.repeat(5 * 1024 * 1024) } }] });
    expect(huge.status).toBe(413);

    const readOnlyId = 'le_import';
    await t.db.insert(questions).values({
      id: readOnlyId,
      topicId: first.topicId,
      type: 'mcq',
      bank: 'legal_en',
      text: { uz: 'Q' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 0,
    });
    const reserved = await rig.call('post', '/import?dryRun=true').send({
      items: [{ ...first, id: readOnlyId }],
    });
    expect(importQuestionsResponseSchema.parse(reserved.body).errors).toHaveLength(1);

    for (let i = 0; i < 5; i += 1) {
      expect((await rig.call('post', '/import').send({ items: [] })).status).toBe(200);
    }
    expect((await rig.call('post', '/import').send({ items: [] })).status).toBe(429);
    expect((await rig.call('post', '/import?dryRun=true').send({ items: [] })).status).toBe(200);
  }, 60_000);
});
