import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertTopic, insertUser } from '../../../../tests/helpers/db-fixtures.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../../tests/setup/db.js';
import { signAccessToken } from '../../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  DEMO_SIZE,
  DEV_JWT_ACCESS_SECRET,
} from '../../../core/config/constants.js';
import { userQuestionState } from '../../../core/db/schema/activity.js';
import { questions } from '../../../core/db/schema/content.js';
import type { NewQuestion } from '../../../core/db/schema/content.js';
import { attemptViewSchema } from '../attempts.schema.js';

const t = useTestDb();

const TOPIC_IDS = Array.from({ length: 12 }, (_, i) => `demo_topic_${i + 1}`);
const [SHORT_TOPIC, SEEN_TOPIC] = TOPIC_IDS as [string, string];

const topicQuestions = (
  topicId: string,
  size: number,
  overrides: Partial<NewQuestion> = {},
  prefix = topicId,
): NewQuestion[] =>
  Array.from({ length: size }, (_, i) => ({
    id: `${prefix}_q_${i + 1}`,
    topicId,
    type: 'mcq',
    bank: 'practice',
    text: { uz: 'Savol' },
    options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
    correctIndex: 0,
    ...overrides,
  }));

async function setup() {
  for (const [index, id] of TOPIC_IDS.entries()) {
    await insertTopic(t.db, { id, sort: index + 1 });
    await t.db.insert(questions).values(topicQuestions(id, id === SHORT_TOPIC ? 1 : 8));
  }
  await t.db
    .insert(questions)
    .values([
      ...topicQuestions(SHORT_TOPIC, 5, { isActive: false }, 'off'),
      ...topicQuestions(SHORT_TOPIC, 5, { deletedAt: new Date() }, 'deleted'),
      ...topicQuestions(SHORT_TOPIC, 5, { bank: 'cert_y1' }, 'cert'),
    ]);
  const redis = fakeRedisHandle(new FakeRedisClient(), true);
  return buildTestApp({ db: t.handle, redis }).app;
}

function expectAllTopicsCovered(body: unknown) {
  const { items } = attemptViewSchema.parse(body);
  expect(new Set(items.map((item) => item.questionId)).size).toBe(DEMO_SIZE);
  expect(items.some((item) => /^(off|deleted|cert)_/.test(item.questionId))).toBe(false);
  for (const topicId of TOPIC_IDS) {
    const count = items.filter((item) => item.topicId === topicId).length;
    if (topicId === SHORT_TOPIC) {
      expect(count).toBe(1);
    } else {
      expect(count).toBeGreaterThanOrEqual(2);
    }
  }
  return items;
}

describe('demo question draw (postgres)', () => {
  it('covers every topic for a guest, from the database and from the cached pool', async () => {
    const app = await setup();
    for (let run = 0; run < 2; run += 1) {
      const res = await request(app).post('/api/attempts').send({ kind: 'demo' });
      expect(res.status).toBe(201);
      expectAllTopicsCovered(res.body);
    }
  });

  it('keeps a topic the user has fully seen, without extra seen questions', async () => {
    const app = await setup();
    const user = await insertUser(t.db);
    await t.db.insert(userQuestionState).values(
      topicQuestions(SEEN_TOPIC, 8).map(({ id }) => ({
        userId: user.id,
        questionId: id,
        seenAt: new Date('2026-01-01T00:00:00Z'),
      })),
    );
    const token = await signAccessToken(
      { sub: user.id, role: 'user' },
      { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
    );

    const res = await request(app)
      .post('/api/attempts')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${token}`)
      .send({ kind: 'demo' });
    expect(res.status).toBe(201);
    const items = expectAllTopicsCovered(res.body);
    expect(items.filter((item) => item.topicId === SEEN_TOPIC)).toHaveLength(2);
  });
});
