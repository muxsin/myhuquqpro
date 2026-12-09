import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { auditCount, buildAdminRig, ORIGIN } from '../../../tests/helpers/admin-content-rig.js';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';

const t = useTestDb();

const PATH = '/api/admin/videos';

describe('admin videos (postgres)', () => {
  it('parses the YouTube url, checks the topic, and rejects bad urls without audit rows', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    await insertTopic(t.db, { id: 'mehnat' });
    const send = (body: object) =>
      request(r.app).post(PATH).set('Cookie', r.adminCookie).set('Origin', ORIGIN).send(body);

    for (const url of [
      'javascript:alert(1)',
      'https://example.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/short',
      'dQw4w9WgXcQ',
      `https://www.youtube.com/watch?v=dQw4w9WgXcQ&v=aaaaaaaaaaa`,
      'https://user:pw@www.youtube.com/watch?v=dQw4w9WgXcQ',
    ]) {
      expect((await send({ title: { uz: 'Video' }, url })).status).toBe(422);
    }
    expect(
      (await send({ title: { uz: 'Video' }, url: 'https://youtu.be/dQw4w9WgXcQ', youtubeId: 'x' }))
        .status,
    ).toBe(422);
    expect(
      (
        await send({
          title: { uz: 'Video' },
          topicId: 'missing',
          url: 'https://youtu.be/dQw4w9WgXcQ',
        })
      ).status,
    ).toBe(422);
    expect(await auditCount(t.db)).toBe(0);

    const ok = await send({
      title: { uz: 'Video', ru: 'Видео' },
      topicId: 'mehnat',
      url: 'https://youtu.be/dQw4w9WgXcQ',
    });
    expect(ok.status).toBe(201);
    const item = (ok.body as { item: { id: string; youtubeId: string; topicId: string } }).item;
    expect(item.youtubeId).toBe('dQw4w9WgXcQ');
    expect(item.topicId).toBe('mehnat');

    const patched = await request(r.app)
      .patch(`${PATH}/${item.id}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ url: 'https://www.youtube.com/embed/aaaaaaaaaaa', topicId: null });
    expect(patched.status).toBe(200);
    expect((patched.body as { item: { youtubeId: string; topicId: null } }).item).toMatchObject({
      youtubeId: 'aaaaaaaaaaa',
      topicId: null,
    });

    const bad = await request(r.app)
      .patch(`${PATH}/${item.id}`)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ url: 'https://evil.example/x' });
    expect(bad.status).toBe(422);
    expect(await auditCount(t.db)).toBe(2);
  });

  it('still succeeds when front revalidation fails', async () => {
    const r = await buildAdminRig(t.db, t.handle);
    r.revalidator.revalidateTags.mockRejectedValue(new Error('down'));
    const res = await request(r.app)
      .post(PATH)
      .set('Cookie', r.adminCookie)
      .set('Origin', ORIGIN)
      .send({ title: { uz: 'Video' }, url: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(res.status).toBe(201);
    expect(await auditCount(t.db)).toBe(1);
  });
});
