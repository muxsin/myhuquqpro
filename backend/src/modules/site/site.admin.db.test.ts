import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { LANDING_SLUGS } from '../../core/config/site.js';
import { landingPages } from '../../core/db/schema/content.js';

const t = useTestDb();

const LANDING = '/api/admin/landing-pages';
const TICKER = '/api/admin/ticker';
const text = (uz: string) => ({ uz });

async function seedLanding(slugs: readonly string[] = LANDING_SLUGS) {
  await t.db.insert(landingPages).values(
    slugs.map((slug) => ({
      slug,
      title: text(`Title ${slug}`),
      description: text('d'),
      keywords: text('k'),
      pill: text('p'),
      h1: text('h'),
      lead: text('l'),
      blocks: [{ heading: text('H'), body: text('B') }],
    })),
  );
}

describe('admin landing pages (postgres)', () => {
  it('lists the six pages in fixed order and patches blocks with audit and revalidation', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await seedLanding([...LANDING_SLUGS].reverse());
    const list = await request(r.app).get(LANDING).set('Cookie', r.adminCookie);
    expect(list.status).toBe(200);
    expect((list.body as { items: { slug: string }[] }).items.map((i) => i.slug)).toEqual([
      ...LANDING_SLUGS,
    ]);

    const slug = LANDING_SLUGS[1];
    const marker = '<script>alert(1)</script>';
    const res = await request(r.app)
      .patch(`${LANDING}/${slug}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ h1: text(marker), blocks: [{ heading: text('A'), body: { uz: 'B', ru: 'Б' } }] });
    expect(res.status).toBe(200);
    const item = (
      res.body as { item: { h1: { uz: string }; blocks: unknown[]; updatedAt: string } }
    ).item;
    expect(item.h1.uz).toBe(marker);
    expect(item.blocks).toHaveLength(1);
    expect(await auditCount(t.db)).toBe(1);
    expect(r.revalidator.revalidateTags).toHaveBeenLastCalledWith([`landing:${slug}`, 'sitemap']);
  });

  it('rejects unknown slugs, bad blocks, unknown fields, and non-admins', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await seedLanding(LANDING_SLUGS.slice(0, 5));
    const patch = (slug: string, body: object, cookie = r.adminCookie) =>
      request(r.app)
        .patch(`${LANDING}/${slug}`)
        .set('Cookie', cookie)
        .set('Origin', ORIGIN)
        .send(body);
    const slug = LANDING_SLUGS[0];

    expect((await patch('about-us', { h1: text('x') })).status).toBe(404);
    expect((await patch(LANDING_SLUGS[5], { h1: text('x') })).status).toBe(404);
    expect((await patch(slug, { blocks: [] })).status).toBe(422);
    expect(
      (
        await patch(slug, {
          blocks: Array.from({ length: 31 }, () => ({ heading: text('h'), body: text('b') })),
        })
      ).status,
    ).toBe(422);
    expect((await patch(slug, { blocks: [{ heading: text('h') }] })).status).toBe(422);
    expect(
      (await patch(slug, { blocks: [{ heading: text('h'), body: text('b'), html: '<b>' }] }))
        .status,
    ).toBe(422);
    expect((await patch(slug, { blocks: [{ heading: text(' '), body: text('b') }] })).status).toBe(
      422,
    );
    expect((await patch(slug, { h1: text('x'.repeat(1001)) })).status).toBe(422);
    expect((await patch(slug, { slug: 'other' })).status).toBe(422);
    expect((await patch(slug, { h1: { ru: 'only ru' } })).status).toBe(422);
    expect((await patch(slug, {})).status).toBe(422);
    expect((await patch(slug, { h1: text('x') }, r.userCookie)).status).toBe(403);
    expect(
      (
        await request(r.app)
          .patch(`${LANDING}/${slug}`)
          .send({ h1: text('x') })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(r.app)
          .delete(`${LANDING}/${slug}`)
          .set('Cookie', r.adminCookie)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(404);
    expect(await auditCount(t.db)).toBe(0);
  });
});

describe('admin ticker (postgres)', () => {
  const put = (r: Awaited<ReturnType<typeof buildAdminRig>>, body: object, cookie?: string) =>
    request(r.app)
      .put(TICKER)
      .set('Cookie', cookie ?? r.adminCookie)
      .set('Origin', ORIGIN)
      .send(body);

  it('returns defaults, replaces lines, normalises url, and resets to the 4 defaults', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    const initial = await request(r.app).get(TICKER).set('Cookie', r.adminCookie);
    expect(initial.status).toBe(200);
    expect((initial.body as { lines: unknown[] }).lines).toHaveLength(4);

    const saved = await put(r, {
      lines: [
        { text: text('<b>Yangilik</b>'), url: 'https://t.me/x' },
        { text: text('Url yoq') },
        { text: text('Null url'), url: null },
      ],
    });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      lines: [
        { text: text('<b>Yangilik</b>'), url: 'https://t.me/x' },
        { text: text('Url yoq'), url: null },
        { text: text('Null url'), url: null },
      ],
    });
    expect(r.revalidator.revalidateTags).toHaveBeenLastCalledWith(['ticker']);
    const read = await request(r.app).get(TICKER).set('Cookie', r.adminCookie);
    expect((read.body as { lines: unknown[] }).lines).toHaveLength(3);
    expect(await auditCount(t.db)).toBe(1);

    const reset = await request(r.app)
      .post(`${TICKER}/reset`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN);
    expect(reset.status).toBe(200);
    expect((reset.body as { lines: unknown[] }).lines).toHaveLength(4);
    const again = await request(r.app).get(TICKER).set('Cookie', r.adminCookie);
    expect(again.body).toEqual(reset.body);
    expect(await auditCount(t.db)).toBe(2);
  });

  it('rejects bad lines, urls, unknown fields, guests, plain users and foreign origins', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    const line = (extra: object = {}) => ({ text: text('ok'), ...extra });

    expect((await put(r, { lines: [] })).status).toBe(422);
    expect((await put(r, { lines: Array.from({ length: 11 }, () => line()) })).status).toBe(422);
    expect((await put(r, { lines: Array.from({ length: 10 }, () => line()) })).status).toBe(200);
    expect((await put(r, { lines: [{ text: text('x'.repeat(201)) }] })).status).toBe(422);
    expect((await put(r, { lines: [{ text: text('') }] })).status).toBe(422);
    expect((await put(r, { lines: [{ text: { ru: 'no uz' } }] })).status).toBe(422);
    expect((await put(r, { lines: [{ text: 'plain string' }] })).status).toBe(422);
    for (const url of [
      'http://t.me/x',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '//evil.example',
      'https://',
      'https://user:pw@evil.example',
      '',
    ]) {
      expect((await put(r, { lines: [line({ url })] })).status).toBe(422);
    }
    expect((await put(r, { lines: [line({ isAdmin: true })] })).status).toBe(422);
    expect((await put(r, { lines: [line()], extra: 1 })).status).toBe(422);
    expect((await put(r, { lines: [line()] }, r.userCookie)).status).toBe(403);
    expect(
      (
        await request(r.app)
          .put(TICKER)
          .send({ lines: [line()] })
      ).status,
    ).toBe(401);
    const foreign = await request(r.app)
      .put(TICKER)
      .set('Cookie', r.adminCookie)
      .set('Origin', 'https://evil.example')
      .send({ lines: [line()] });
    expect(foreign.status).toBe(403);
    const resetAsUser = await request(r.app)
      .post(`${TICKER}/reset`)
      .set('Cookie', r.userCookie)
      .set('Origin', ORIGIN);
    expect(resetAsUser.status).toBe(403);
    expect(await auditCount(t.db)).toBe(1);
  });
});
