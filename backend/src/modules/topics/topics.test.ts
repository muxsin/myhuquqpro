import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { TOPICS_CACHE_KEY, TOPICS_CACHE_TTL_SECONDS } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { topicsResponseSchema } from './topics.schema.js';
import { createTopicsService } from './topics.service.js';

function makeTopicsDb(rows: unknown[]) {
  const orderBy = vi.fn().mockResolvedValue(rows);
  const groupBy = vi.fn().mockReturnValue({ orderBy });
  const leftJoin = vi.fn().mockReturnValue({ groupBy });
  const from = vi.fn().mockReturnValue({ leftJoin });
  const select = vi.fn().mockReturnValue({ from });
  return { select } as unknown as RootDatabase;
}

describe('topics service (unit)', () => {
  it('returns cached topics on Redis hit without querying Postgres', async () => {
    const client = new FakeRedisClient();
    const cached = {
      topics: [
        {
          id: 'const',
          sort: 1,
          icon: 'scale',
          name: { uz: 'Konstitutsiya' },
          description: { uz: 'Asosiy qonun' },
          practiceCount: 40,
        },
      ],
    };
    client.values.set(TOPICS_CACHE_KEY, JSON.stringify(cached));

    const db = makeTopicsDb([]);
    const { logger } = captureLogger();
    const service = createTopicsService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listTopics();
    expect(result).toEqual(cached);
    expect((db as unknown as { select: ReturnType<typeof vi.fn> }).select).not.toHaveBeenCalled();
    expect(client.calls).toEqual([`get:${TOPICS_CACHE_KEY}`]);
  });

  it('populates Redis cache on miss with 3600s TTL', async () => {
    const rows = [
      {
        id: 'civil',
        sort: 2,
        icon: 'book',
        name: { uz: 'Fuqarolik' },
        description: { uz: 'Fuqarolik huquqi' },
        practiceCount: 15,
      },
    ];
    const db = makeTopicsDb(rows);
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const service = createTopicsService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
    });

    const result = await service.listTopics();
    expect(result).toEqual({ topics: rows });
    expect(client.ttlExArgs.get(TOPICS_CACHE_KEY)).toBe(TOPICS_CACHE_TTL_SECONDS);
  });

  it('falls back to Postgres when Redis hangs, fails, or holds corrupt JSON', async () => {
    const rows = [
      {
        id: 'const',
        sort: 1,
        icon: 'scale',
        name: { uz: 'Konstitutsiya' },
        description: { uz: 'Tavsif' },
        practiceCount: 10,
      },
    ];
    const db = makeTopicsDb(rows);
    const client = new FakeRedisClient();
    client.mode = 'hang';
    const { logger, lines } = captureLogger();
    const service = createTopicsService({
      db,
      redis: fakeRedisHandle(client, true),
      logger,
      cacheTimeoutMs: 15,
    });

    const first = await service.listTopics();
    expect(first).toEqual({ topics: rows });

    client.mode = 'fail';
    const second = await service.listTopics();
    expect(second).toEqual({ topics: rows });

    client.mode = 'ok';
    client.values.set(TOPICS_CACHE_KEY, JSON.stringify({ topics: [{ bad: true }] }));
    const third = await service.listTopics();
    expect(third).toEqual({ topics: rows });
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);
  });
});

describe('GET /api/topics route (unit)', () => {
  it('returns validated topics payload', async () => {
    const client = new FakeRedisClient();
    client.values.set(TOPICS_CACHE_KEY, JSON.stringify({ topics: [] }));
    const { app } = buildTestApp({
      redis: fakeRedisHandle(client, true),
      db: { ...fakeDb(), db: makeTopicsDb([]) },
    });

    const res = await request(app).get('/api/topics');
    expect(res.status).toBe(200);
    expect(topicsResponseSchema.parse(res.body)).toEqual({ topics: [] });
  });
});
