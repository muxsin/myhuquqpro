import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { TOPICS_CACHE_KEY, TOPICS_CACHE_TTL_SECONDS } from '../../core/config/constants.js';
import { questions } from '../../core/db/schema/content.js';
import { topicsResponseSchema } from './topics.schema.js';

const t = useTestDb();

describe('GET /api/topics (postgres)', () => {
  it('returns empty list when no topics exist', async () => {
    const { app } = buildTestApp({ db: t.handle });
    const res = await request(app).get('/api/topics');
    expect(res.status).toBe(200);
    expect(topicsResponseSchema.parse(res.body)).toEqual({ topics: [] });
  });

  it('orders topics by sort ASC, counts only active non-deleted practice questions, and caches in Redis', async () => {
    const topicB = await insertTopic(t.db, {
      id: 'topic_b',
      sort: 2,
      icon: 'book',
      name: { uz: 'Ikkinchi mavzu' },
      description: { uz: 'Tavsif B' },
    });
    const topicA = await insertTopic(t.db, {
      id: 'topic_a',
      sort: 1,
      icon: 'scale',
      name: { uz: 'Birinchi mavzu' },
      description: { uz: 'Tavsif A' },
    });
    const topicEmpty = await insertTopic(t.db, {
      id: 'topic_empty',
      sort: 3,
      icon: 'shield',
      name: { uz: 'Bosh mavzu' },
      description: { uz: 'Tavsif Empty' },
    });

    await t.db.insert(questions).values([
      {
        id: 'q_a_1',
        topicId: topicA.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Savol 1' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_a_2',
        topicId: topicA.id,
        type: 'open',
        bank: 'practice',
        text: { uz: 'Savol 2' },
        acceptedAnswers: ['javob'],
        isActive: true,
      },
      {
        id: 'q_a_inactive',
        topicId: topicA.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Nofaol' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: false,
      },
      {
        id: 'q_a_deleted',
        topicId: topicA.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'Ochirildi' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
        deletedAt: new Date(),
      },
      {
        id: 'q_a_exam',
        topicId: topicA.id,
        type: 'mcq',
        bank: 'cert_y1',
        text: { uz: 'Imtihon' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
        isActive: true,
      },
      {
        id: 'q_b_1',
        topicId: topicB.id,
        type: 'mcq',
        bank: 'practice',
        text: { uz: 'B savol' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 1,
        isActive: true,
      },
    ]);

    const redisClient = new FakeRedisClient();
    const { app } = buildTestApp({
      db: t.handle,
      redis: fakeRedisHandle(redisClient, true),
    });

    const firstRes = await request(app).get('/api/topics');
    expect(firstRes.status).toBe(200);
    const parsed = topicsResponseSchema.parse(firstRes.body);
    expect(parsed.topics).toEqual([
      {
        id: topicA.id,
        sort: 1,
        icon: 'scale',
        name: { uz: 'Birinchi mavzu' },
        description: { uz: 'Tavsif A' },
        practiceCount: 2,
      },
      {
        id: topicB.id,
        sort: 2,
        icon: 'book',
        name: { uz: 'Ikkinchi mavzu' },
        description: { uz: 'Tavsif B' },
        practiceCount: 1,
      },
      {
        id: topicEmpty.id,
        sort: 3,
        icon: 'shield',
        name: { uz: 'Bosh mavzu' },
        description: { uz: 'Tavsif Empty' },
        practiceCount: 0,
      },
    ]);
    expect(redisClient.ttlExArgs.get(TOPICS_CACHE_KEY)).toBe(TOPICS_CACHE_TTL_SECONDS);

    redisClient.mode = 'fail';
    const fallbackRes = await request(app).get('/api/topics');
    expect(fallbackRes.status).toBe(200);
    expect(topicsResponseSchema.parse(fallbackRes.body)).toEqual(parsed);
  });
});
