import { describe, expect, it, vi } from 'vitest';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { loadCachedQuestionPool, loadCachedTopicQuestionPool } from './question-pool.js';
import type { QuestionPoolItem, TopicQuestionPoolItem } from './question-pool.js';
import { CACHE_TTL, questionIdsCacheKey, questionTopicsCacheKey } from '../cache/keys.js';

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

describe('loadCachedTopicQuestionPool', () => {
  const rows: TopicQuestionPoolItem[] = [
    { id: 'q1', type: 'mcq', topicId: 'mehnat' },
    { id: 'q2', type: 'open', topicId: null },
  ];

  it('caches topicId under its own key and leaves the entry of the previous release alone', async () => {
    const client = new FakeRedisClient();
    const { logger, lines } = captureLogger();
    const deps = { redis: fakeRedisHandle(client, true), logger };
    const oldKey = questionIdsCacheKey('all', 'practice');
    const oldValue = JSON.stringify([{ id: 'old', type: 'mcq' }]);
    client.values.set(oldKey, oldValue);

    const missDb = vi.fn().mockResolvedValue(rows);
    expect(
      await loadCachedTopicQuestionPool({ deps, bank: 'practice', loadFromDb: missDb }),
    ).toEqual(rows);
    expect(missDb).toHaveBeenCalledTimes(1);
    expect(client.ttlExArgs.get(questionTopicsCacheKey('practice'))).toBe(CACHE_TTL.questionIds);
    expect(client.values.get(oldKey)).toBe(oldValue);
    expect(lines.some((l) => l.level === LEVEL.warn)).toBe(false);

    const hitDb = vi.fn().mockResolvedValue([]);
    expect(
      await loadCachedTopicQuestionPool({ deps, bank: 'practice', loadFromDb: hitDb }),
    ).toEqual(rows);
    expect(hitDb).not.toHaveBeenCalled();
  });

  it('reloads from DB when the cached entry has no topicId', async () => {
    const client = new FakeRedisClient();
    const { logger } = captureLogger();
    const key = questionTopicsCacheKey('practice');
    client.values.set(key, JSON.stringify([{ id: 'q1', type: 'mcq' }]));

    expect(
      await loadCachedTopicQuestionPool({
        deps: { redis: fakeRedisHandle(client, true), logger },
        bank: 'practice',
        loadFromDb: () => Promise.resolve(rows),
      }),
    ).toEqual(rows);
    expect(JSON.parse(client.values.get(key)!)).toEqual(rows);
  });
});
