import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { CACHE_KEYS, questionIdsCacheKey } from '../../core/cache/keys.js';
import { LEGAL_EN_TOPIC_ID } from '../../core/config/constants.js';
import { legalTerms, questions } from '../../core/db/schema/content.js';

const t = useTestDb();

const PATH = '/api/admin/legal-english/terms';

const term = (en: string, uz: string) => ({
  en,
  translation: { uz },
  category: 'civil',
});

async function seedFour() {
  await insertTopic(t.db, { id: LEGAL_EN_TOPIC_ID });
  await t.db.insert(legalTerms).values(
    ['contract', 'tort', 'lien', 'bail'].map((en, index) => ({
      id: en,
      en,
      translation: { uz: `${en} uz` },
      category: 'civil',
      example: null,
      position: index + 1,
    })),
  );
}

describe('admin legal terms (postgres)', () => {
  it('derives the id, syncs legal_en questions on every write, and reports duplicates as 409', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await seedFour();
    const send = (method: 'post' | 'patch' | 'delete', url: string, body?: object) =>
      request(r.app)[method](url).set('Cookie', r.adminCookie).set('Origin', ORIGIN).send(body);

    r.redis.values.set(CACHE_KEYS.legalEnglishAll, '{}');
    r.redis.values.set(questionIdsCacheKey('all', 'legal_en'), '[]');

    const created = await send('post', PATH, term("Statute of Limitation's", 'Muddat'));
    expect(created.status).toBe(201);
    const item = (created.body as { item: { id: string; example: null } }).item;
    expect(item.id).toBe('statute-of-limitations');
    expect(item.example).toBeNull();
    expect(r.redis.values.has(CACHE_KEYS.legalEnglishAll)).toBe(false);
    expect(r.redis.values.has(questionIdsCacheKey('all', 'legal_en'))).toBe(false);
    expect(r.revalidator.revalidateTags).toHaveBeenLastCalledWith(['legal-english']);

    const synced = await t.db
      .select()
      .from(questions)
      .where(eq(questions.id, `le_${item.id}`));
    expect(synced).toHaveLength(1);
    expect(synced[0]?.bank).toBe('legal_en');

    expect((await send('post', PATH, term('statute of limitations', 'Boshqa'))).status).toBe(409);
    expect(await auditCount(t.db)).toBe(1);

    const patched = await send('patch', `${PATH}/${item.id}`, {
      translation: { uz: 'Da’vo muddati' },
    });
    expect(patched.status).toBe(200);
    const [after] = await t.db
      .select()
      .from(questions)
      .where(eq(questions.id, `le_${item.id}`));
    expect(JSON.stringify(after?.options)).toContain('Da’vo muddati');

    const removed = await send('delete', `${PATH}/${item.id}`);
    expect(removed.status).toBe(200);
    const [gone] = await t.db
      .select()
      .from(questions)
      .where(eq(questions.id, `le_${item.id}`));
    expect(gone?.isActive).toBe(false);
    expect(await auditCount(t.db)).toBe(3);

    const blocked = await send('delete', `${PATH}/contract`);
    expect(blocked.status).toBe(409);
    expect(await auditCount(t.db)).toBe(3);
    expect(await t.db.select().from(legalTerms)).toHaveLength(4);
  });

  it('rejects terms with no latin letters, bad ids, unknown fields, and non-admins', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await seedFour();
    const post = (body: object, cookie = r.adminCookie) =>
      request(r.app).post(PATH).set('Cookie', cookie).set('Origin', ORIGIN).send(body);

    expect((await post(term('!!!', 'x'))).status).toBe(422);
    expect((await post({ ...term('abc', 'x'), id: 'custom' })).status).toBe(422);
    expect((await post(term('abc', 'x'), r.userCookie)).status).toBe(403);
    expect((await request(r.app).post(PATH).send(term('abc', 'x'))).status).toBe(401);
    const badId = await request(r.app)
      .patch(`${PATH}/Not_Valid`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ category: 'x' });
    expect(badId.status).toBe(422);
    const missing = await request(r.app)
      .patch(`${PATH}/no-such-term`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ category: 'x' });
    expect(missing.status).toBe(404);
    expect(await auditCount(t.db)).toBe(0);
  });

  it('refuses a write that would leave too few terms for the question bank', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await insertTopic(t.db, { id: LEGAL_EN_TOPIC_ID });
    const res = await request(r.app)
      .post(PATH)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send(term('contract', 'Shartnoma'));
    expect(res.status).toBe(409);
    expect(await t.db.select().from(legalTerms)).toHaveLength(0);
    expect(await auditCount(t.db)).toBe(0);
  });
});
