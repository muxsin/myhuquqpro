import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { loadCachedQuestionPool } from './question-pool.js';
import type { QuestionPoolItem } from './question-pool.js';
import { CACHE_TTL, questionIdsCacheKey } from '../cache/keys.js';

describe('loadCachedQuestionPool', () => {
  it('loads directly from DB when redis or logger is omitted', async () => {
    const rows: QuestionPoolItem[] = [{ id: 'q1', type: 'mcq' }];
    const loadFromDb = vi.fn().mockResolvedValue(rows);

    const result = await loadCachedQuestionPool({
      deps: {},
      topicId: 'konstitutsiya',
      bank: 'practice',
      loadFromDb,
    });

    expect(result).toEqual(rows);
    expect(loadFromDb).toHaveBeenCalledTimes(1);
  });

  it('caches only { id, type }[] on miss, returns cached items on hit, and never caches empty pools', async () => {
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const deps = { redis: fakeRedisHandle(client, true), logger };
    const key = questionIdsCacheKey('konstitutsiya', 'practice');

    const empty = await loadCachedQuestionPool({
      deps,
      topicId: 'konstitutsiya',
      bank: 'practice',
      loadFromDb: () => Promise.resolve([]),
    });
    expect(empty).toEqual([]);
    expect(client.values.has(key)).toBe(false);

    const rows: QuestionPoolItem[] = [
      { id: 'q1', type: 'mcq' },
      { id: 'q2', type: 'open' },
    ];
    const missDb = vi.fn().mockResolvedValue(rows);
    expect(
      await loadCachedQuestionPool({
        deps,
        topicId: 'konstitutsiya',
        bank: 'practice',
        loadFromDb: missDb,
      }),
    ).toEqual(rows);
    expect(client.ttlExArgs.get(key)).toBe(CACHE_TTL.questionIds);
    expect(JSON.parse(client.values.get(key)!)).toEqual(rows);

    const hitDb = vi.fn().mockResolvedValue([]);
    expect(
      await loadCachedQuestionPool({
        deps,
        topicId: 'konstitutsiya',
        bank: 'practice',
        loadFromDb: hitDb,
      }),
    ).toEqual(rows);
    expect(hitDb).not.toHaveBeenCalled();
  });

  it('rejects cached entries containing extra fields like seenIds and falls back to DB', async () => {
    const client = new FakeRedisClient();
    const { logger, lines } = captureLogger();
    const key = questionIdsCacheKey('konstitutsiya', 'practice');
    client.values.set(key, JSON.stringify([{ id: 'q1', type: 'mcq', seenIds: ['u1'] }]));

    const fresh: QuestionPoolItem[] = [{ id: 'q1', type: 'mcq' }];
    const result = await loadCachedQuestionPool({
      deps: { redis: fakeRedisHandle(client, true), logger, cacheTimeoutMs: 15 },
      topicId: 'konstitutsiya',
      bank: 'practice',
      loadFromDb: () => Promise.resolve(fresh),
    });

    expect(result).toEqual(fresh);
    expect(JSON.parse(client.values.get(key)!)).toEqual(fresh);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(true);

    client.mode = 'fail';
    expect(
      await loadCachedQuestionPool({
        deps: { redis: fakeRedisHandle(client, true), logger, cacheTimeoutMs: 15 },
        topicId: 'konstitutsiya',
        bank: 'practice',
        loadFromDb: () => Promise.resolve(fresh),
      }),
    ).toEqual(fresh);
  });
});
