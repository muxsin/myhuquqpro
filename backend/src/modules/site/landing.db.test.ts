import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import {
  LANDING_CACHE_PREFIX,
  LANDING_CACHE_TTL_SECONDS,
  LANDING_LIST_CACHE_KEY,
} from '../../core/config/constants.js';
import { LANDING_SLUGS } from '../../core/config/site.js';
import { landingPages } from '../../core/db/schema/content.js';
import { publicLandingListResponseSchema, publicLandingResponseSchema } from './landing.schema.js';

const t = useTestDb();
const text = (uz: string) => ({ uz });

async function seedLanding(slugs: readonly string[] = LANDING_SLUGS) {
  await t.db.insert(landingPages).values(
    slugs.map((slug) => ({
      slug,
      title: text(`Title ${slug}`),
      description: text(`Description ${slug}`),
      keywords: text(`Keywords ${slug}`),
      pill: text(`Pill ${slug}`),
      h1: text(`H1 ${slug}`),
      lead: text(`Lead ${slug}`),
      blocks: [{ heading: text('H'), body: text('B') }],
    })),
  );
}

describe('GET /api/landing (postgres)', () => {
  it('returns seeded landing pages (list and by slug) and 404 for unknown slug', async () => {
    await seedLanding([...LANDING_SLUGS].reverse());
    const { app } = buildTestApp({ db: t.handle });

    const listRes = await request(app).get('/api/landing');
    expect(listRes.status).toBe(200);
    const listParsed = publicLandingListResponseSchema.parse(listRes.body);
    expect(listParsed.items.map((item) => item.slug)).toEqual([...LANDING_SLUGS]);

    const slug = LANDING_SLUGS[0];
    const itemRes = await request(app).get(`/api/landing/${slug}`);
    expect(itemRes.status).toBe(200);
    const itemParsed = publicLandingResponseSchema.parse(itemRes.body);
    expect(itemParsed.item.slug).toBe(slug);
    expect(itemParsed.item.title).toEqual({ uz: `Title ${slug}` });

    const unknownRes = await request(app).get('/api/landing/unknown-page');
    expect(unknownRes.status).toBe(404);
    expect(errorBody(unknownRes).error.code).toBe('NOT_FOUND');
  });

  it('caches landing pages in Redis and invalidates slug + list cache on admin PATCH', async () => {
    await seedLanding();
    const r = await buildAdminRig(t.db, t.handle);
    const slug = LANDING_SLUGS[1];
    const slugCacheKey = `${LANDING_CACHE_PREFIX}${slug}`;

    // Warm slug and list caches
    const itemRes = await request(r.app).get(`/api/landing/${slug}`);
    expect(itemRes.status).toBe(200);
    expect(r.redis.values.has(slugCacheKey)).toBe(true);
    expect(r.redis.ttlExArgs.get(slugCacheKey)).toBe(LANDING_CACHE_TTL_SECONDS);

    const listRes = await request(r.app).get('/api/landing');
    expect(listRes.status).toBe(200);
    expect(r.redis.values.has(LANDING_LIST_CACHE_KEY)).toBe(true);
    expect(r.redis.ttlExArgs.get(LANDING_LIST_CACHE_KEY)).toBe(LANDING_CACHE_TTL_SECONDS);

    // Admin PATCH invalidates both slug and list caches
    const patched = await request(r.app)
      .patch(`/api/admin/landing-pages/${slug}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ h1: text('Yangi sarlavha') });
    expect(patched.status).toBe(200);
    expect(r.redis.values.has(slugCacheKey)).toBe(false);
    expect(r.redis.values.has(LANDING_LIST_CACHE_KEY)).toBe(false);

    // Subsequent reads reflect the updated value and re-populate cache
    const afterItem = await request(r.app).get(`/api/landing/${slug}`);
    expect(afterItem.status).toBe(200);
    expect(publicLandingResponseSchema.parse(afterItem.body).item.h1).toEqual({
      uz: 'Yangi sarlavha',
    });
    expect(r.redis.values.has(slugCacheKey)).toBe(true);

    const afterList = await request(r.app).get('/api/landing');
    expect(afterList.status).toBe(200);
    const updatedInList = publicLandingListResponseSchema
      .parse(afterList.body)
      .items.find((item) => item.slug === slug);
    expect(updatedInList?.h1).toEqual({ uz: 'Yangi sarlavha' });
    expect(r.redis.values.has(LANDING_LIST_CACHE_KEY)).toBe(true);
  });
});
