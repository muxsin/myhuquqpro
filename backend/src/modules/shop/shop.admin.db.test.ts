import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { shopItems } from '../../core/db/schema/content.js';

const t = useTestDb();

const PATH = '/api/admin/shop';

async function seed() {
  await t.db.insert(shopItems).values(
    ['a', 'b', 'c'].map((id, index) => ({
      id: `item_${id}`,
      category: 'audio',
      title: { uz: `Mahsulot ${id}` },
      description: { uz: 'Tavsif' },
      priceUzs: 10_000,
      position: index + 1,
    })),
  );
}

describe('admin shop (postgres)', () => {
  it('lists inactive items, patches price and active flag, and revalidates', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await seed();
    const patch = (id: string, body: object) =>
      request(r.app)
        .patch(`${PATH}/${id}`)
        .set('Cookie', r.adminCookie)
        .set('Origin', ORIGIN)
        .send(body);

    const off = await patch('item_a', { isActive: false });
    expect(off.status).toBe(200);
    expect((off.body as { item: { isActive: boolean } }).item.isActive).toBe(false);
    expect(r.revalidator.revalidateTags).toHaveBeenLastCalledWith(['shop']);

    const priced = await patch('item_b', {
      priceUzs: 100_000_000,
      title: { uz: '<img src=x onerror=alert(1)>' },
    });
    expect(priced.status).toBe(200);
    expect(JSON.stringify(priced.body)).toContain('<img src=x onerror=alert(1)>');

    const list = await request(r.app).get(PATH).set('Cookie', r.adminCookie);
    expect((list.body as { items: unknown[] }).items).toHaveLength(3);
    expect(await auditCount(t.db)).toBe(2);
  });

  it('rejects bad prices, unknown fields, missing items and guests', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await seed();
    const patch = (id: string, body: object, cookie = r.adminCookie) =>
      request(r.app).patch(`${PATH}/${id}`).set('Cookie', cookie).set('Origin', ORIGIN).send(body);

    for (const priceUzs of [-1, 100_000_001, 1.5, '5000', null]) {
      expect((await patch('item_a', { priceUzs })).status).toBe(422);
    }
    expect((await patch('item_a', { coins: 5 })).status).toBe(422);
    expect((await patch('item_a', { id: 'x' })).status).toBe(422);
    expect((await patch('item_a', {})).status).toBe(422);
    expect((await patch('nope', { isActive: true })).status).toBe(404);
    expect((await patch('item_a', { isActive: true }, r.userCookie)).status).toBe(403);
    expect((await request(r.app).patch(`${PATH}/item_a`).send({ isActive: true })).status).toBe(
      401,
    );
    expect(
      (await request(r.app).post(PATH).set('Cookie', r.adminCookie).set('Origin', ORIGIN).send({}))
        .status,
    ).toBe(404);
    expect(
      (
        await request(r.app)
          .delete(`${PATH}/item_a`)
          .set('Cookie', r.adminCookie)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(404);
    expect(await auditCount(t.db)).toBe(0);
  });

  it('reorders the full set only', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await seed();
    const reorder = (ids: string[]) =>
      request(r.app)
        .post(`${PATH}/reorder`)
        .set('Cookie', r.adminCookie)
        .set('Origin', ORIGIN)
        .send({ ids });
    expect((await reorder(['item_a', 'item_b'])).status).toBe(422);
    expect((await reorder(['item_a', 'item_b', 'item_x'])).status).toBe(422);
    const ok = await reorder(['item_c', 'item_a', 'item_b']);
    expect(ok.status).toBe(200);
    expect((ok.body as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([
      'item_c',
      'item_a',
      'item_b',
    ]);
    expect(await auditCount(t.db)).toBe(1);
  });
});
