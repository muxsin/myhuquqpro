import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { auditLog } from '../db/schema/audit.js';
import { videos } from '../db/schema/content.js';

const t = useTestDb();

type Domain = {
  name: string;
  path: string;
  entity: string;
  tags: string[];
  create: (n: number) => Record<string, unknown>;
  patch: Record<string, unknown>;
  invalidCreate: Record<string, unknown>;
  hardDelete: boolean;
  textField: (value: string) => Record<string, unknown>;
};

const i18n = (uz: string) => ({ uz });
const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

const domains: Domain[] = [
  {
    name: 'videos',
    path: '/api/admin/videos',
    entity: 'video',
    tags: ['videos'],
    create: (n) => ({ title: i18n(`Video ${n}`), url: YT }),
    patch: { title: i18n('Yangi nom') },
    invalidCreate: { title: i18n('x'), url: 'https://example.com/watch?v=dQw4w9WgXcQ' },
    hardDelete: false,
    textField: (value) => ({ title: i18n(value) }),
  },
  {
    name: 'cheatsheet',
    path: '/api/admin/cheatsheet',
    entity: 'cheatsheet',
    tags: ['cheatsheet'],
    create: (n) => ({ topic: i18n(`T${n}`), metric: i18n('M'), rule: i18n('R') }),
    patch: { rule: i18n('Yangi qoida') },
    invalidCreate: { topic: i18n('T'), metric: i18n('M') },
    hardDelete: true,
    textField: (value) => ({ topic: i18n(value) }),
  },
  {
    name: 'laws',
    path: '/api/admin/laws',
    entity: 'law',
    tags: ['laws'],
    create: (n) => ({
      number: `${n}-son`,
      title: i18n(`Qonun ${n}`),
      url: 'https://lex.uz/docs/1',
    }),
    patch: { url: 'https://lex.uz/docs/2' },
    invalidCreate: { number: '1', title: i18n('Q'), url: 'javascript:alert(1)' },
    hardDelete: true,
    textField: (value) => ({ title: i18n(value) }),
  },
  {
    name: 'consulting cases',
    path: '/api/admin/consulting',
    entity: 'consulting_case',
    tags: ['consulting'],
    create: (n) => ({ badge: i18n('B'), title: i18n(`Case ${n}`), solution: i18n('S') }),
    patch: { solution: i18n('Yangi yechim') },
    invalidCreate: { badge: i18n('B'), title: i18n('T') },
    hardDelete: true,
    textField: (value) => ({ title: i18n(value) }),
  },
  {
    name: 'collocations',
    path: '/api/admin/legal-english/collocations',
    entity: 'collocation',
    tags: ['legal-english'],
    create: (n) => ({ phrase: `phrase ${n}`, meaning: i18n('ma`no') }),
    patch: { phrase: 'updated phrase' },
    invalidCreate: { phrase: '', meaning: i18n('m') },
    hardDelete: true,
    textField: (value) => ({ phrase: value }),
  },
];

describe.each(domains)('admin ordered content: $name (postgres)', (domain) => {
  async function rig() {
    return buildAdminRig(t.db, t.handle);
  }

  function post(r: Awaited<ReturnType<typeof rig>>, path: string, body: unknown) {
    return request(r.app)
      .post(path)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send(body as object);
  }

  it('rejects guests, plain users, and writes without a matching Origin', async () => {
    const r = await rig();
    expect((await request(r.app).get(domain.path)).status).toBe(401);
    expect((await request(r.app).get(domain.path).set('Cookie', r.userCookie)).status).toBe(403);
    const noOrigin = await request(r.app)
      .post(domain.path)
      .set('Cookie', r.adminCookie)
      .send(domain.create(1));
    expect(noOrigin.status).toBe(403);
    const badOrigin = await request(r.app)
      .post(domain.path)
      .set('Cookie', r.adminCookie)
      .set('Origin', 'https://evil.example')
      .send(domain.create(1));
    expect(badOrigin.status).toBe(403);
    const asUser = await request(r.app)
      .post(domain.path)
      .set('Cookie', r.userCookie)
      .set('Origin', ORIGIN)
      .send(domain.create(1));
    expect(asUser.status).toBe(403);
    expect(await auditCount(t.db)).toBe(0);
  });

  it('creates, lists, patches and deletes with exactly one audit row per success', async () => {
    const r = await rig();
    const created = await post(r, domain.path, domain.create(1));
    expect(created.status).toBe(201);
    const id = (created.body as { item: { id: string; position: number } }).item.id;
    expect((created.body as { item: { position: number } }).item.position).toBe(1);
    expect(await auditCount(t.db)).toBe(1);
    expect(r.revalidator.revalidateTags).toHaveBeenLastCalledWith(domain.tags);

    const second = await post(r, domain.path, domain.create(2));
    expect((second.body as { item: { position: number } }).item.position).toBe(2);

    const list = await request(r.app).get(domain.path).set('Cookie', r.adminCookie);
    expect(list.status).toBe(200);
    expect((list.body as { items: unknown[] }).items).toHaveLength(2);
    expect(list.headers['cache-control']).toBe('no-store');

    const patched = await request(r.app)
      .patch(`${domain.path}/${id}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send(domain.patch);
    expect(patched.status).toBe(200);
    expect(await auditCount(t.db)).toBe(3);

    const removed = await request(r.app)
      .delete(`${domain.path}/${id}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN);
    expect(removed.status).toBe(200);
    expect(await auditCount(t.db)).toBe(4);

    const rows = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, `${domain.entity}.delete`));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.entityId).toBe(id);
    expect(rows[0]?.before).not.toBeNull();
    expect(rows[0]?.after ?? null).toBeNull();

    const again = await request(r.app)
      .delete(`${domain.path}/${id}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN);
    expect(again.status).toBe(404);
    expect(await auditCount(t.db)).toBe(4);

    if (!domain.hardDelete) {
      const remaining = await t.db.select().from(videos);
      expect(remaining).toHaveLength(2);
      expect(remaining.filter((v) => v.deletedAt !== null)).toHaveLength(1);
    }
  });

  it('returns 422 for invalid, unknown and empty input and writes no audit row', async () => {
    const r = await rig();
    expect((await post(r, domain.path, domain.invalidCreate)).status).toBe(422);
    expect((await post(r, domain.path, { ...domain.create(1), isAdmin: true })).status).toBe(422);
    expect((await post(r, domain.path, { ...domain.create(1), position: 99 })).status).toBe(422);
    expect((await post(r, domain.path, {})).status).toBe(422);
    const created = await post(r, domain.path, domain.create(1));
    const id = (created.body as { item: { id: string } }).item.id;
    const empty = await request(r.app)
      .patch(`${domain.path}/${id}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({});
    expect(empty.status).toBe(422);
    const unknown = await request(r.app)
      .patch(`${domain.path}/${id}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ ...domain.patch, position: 5 });
    expect(unknown.status).toBe(422);
    const badId = await request(r.app)
      .patch(`${domain.path}/not-a-valid-id!`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send(domain.patch);
    expect(badId.status).toBe(422);
    expect(await auditCount(t.db)).toBe(1);
  });

  it('returns 404 for a missing id', async () => {
    const r = await rig();
    const res = await request(r.app)
      .patch(`${domain.path}/01900000-0000-7000-8000-000000000000`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send(domain.patch);
    expect(res.status).toBe(404);
    expect(errorBody(res).error.code).toBe('NOT_FOUND');
    expect(await auditCount(t.db)).toBe(0);
  });

  it('reorders only with the exact full id set', async () => {
    const r = await rig();
    const ids: string[] = [];
    for (const n of [1, 2, 3]) {
      const res = await post(r, domain.path, domain.create(n));
      ids.push((res.body as { item: { id: string } }).item.id);
    }
    const before = await auditCount(t.db);
    const [a, b, c] = ids as [string, string, string];

    for (const bad of [
      [a, b],
      [a, b, c, c],
      [a, b, '01900000-0000-7000-8000-000000000000'],
      [],
      [a, a, b],
    ]) {
      expect((await post(r, `${domain.path}/reorder`, { ids: bad })).status).toBe(422);
    }
    expect((await post(r, `${domain.path}/reorder`, { ids: [a, b, c], extra: 1 })).status).toBe(
      422,
    );
    expect(await auditCount(t.db)).toBe(before);

    const ok = await post(r, `${domain.path}/reorder`, { ids: [c, a, b] });
    expect(ok.status).toBe(200);
    expect((ok.body as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([c, a, b]);
    expect(await auditCount(t.db)).toBe(before + 1);

    const list = await request(r.app).get(domain.path).set('Cookie', r.adminCookie);
    expect((list.body as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([c, a, b]);
  });

  it('stores markup as plain text and survives SQL-looking input', async () => {
    const r = await rig();
    const marker = `<script>alert(1)</script>'; drop table audit_log; --`;
    const payload = { ...domain.create(1), ...domain.textField(marker) };
    const res = await post(r, domain.path, payload);
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).toContain('<script>alert(1)</script>');
    expect(res.headers['content-type']).toContain('application/json');
  });
});
