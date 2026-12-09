import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import {
  invalidateCache,
  invalidateCacheByPrefix,
  readJsonCache,
  writeJsonCache,
} from './json-cache.js';

const sampleSchema = z.object({ count: z.number().int() });

function setup(options: { ready?: boolean; redis?: boolean } = {}) {
  const client = new FakeRedisClient();
  const captured = captureLogger();
  const redis = options.redis === false ? null : fakeRedisHandle(client, options.ready ?? true);
  return { client, redis, ...captured };
}

describe('json-cache', () => {
  it('writes, reads, and invalidates validated JSON values', async () => {
    const { client, redis, logger } = setup();
    await writeJsonCache({
      redis,
      logger,
      key: 'mhp:test:k',
      value: { count: 42 },
      ttlSeconds: 30,
    });
    expect(client.ttlExArgs.get('mhp:test:k')).toBe(30);

    const hit = await readJsonCache({ redis, logger, key: 'mhp:test:k', schema: sampleSchema });
    expect(hit).toEqual({ count: 42 });

    await invalidateCache({ redis, logger, key: 'mhp:test:k' });
    expect(client.calls).toContain('unlink:mhp:test:k');
    expect(client.calls.some((c) => c.startsWith('del:'))).toBe(false);
    const miss = await readJsonCache({ redis, logger, key: 'mhp:test:k', schema: sampleSchema });
    expect(miss).toBeNull();
  });

  it('returns null without calling client when redis is null or not ready', async () => {
    const missing = setup({ redis: false });
    await writeJsonCache({
      redis: missing.redis,
      logger: missing.logger,
      key: 'k',
      value: { count: 1 },
      ttlSeconds: 30,
    });
    expect(
      await readJsonCache({
        redis: missing.redis,
        logger: missing.logger,
        key: 'k',
        schema: sampleSchema,
      }),
    ).toBeNull();
    await invalidateCache({ redis: missing.redis, logger: missing.logger, key: 'k' });

    const unready = setup({ ready: false });
    await writeJsonCache({
      redis: unready.redis,
      logger: unready.logger,
      key: 'k',
      value: { count: 1 },
      ttlSeconds: 30,
    });
    expect(
      await readJsonCache({
        redis: unready.redis,
        logger: unready.logger,
        key: 'k',
        schema: sampleSchema,
      }),
    ).toBeNull();
    await invalidateCache({ redis: unready.redis, logger: unready.logger, key: 'k' });
    expect(unready.client.calls).toEqual([]);
  });

  it('warns and returns null on malformed JSON or schema mismatch', async () => {
    const { client, redis, logger, lines } = setup();
    client.values.set('bad-json', '{');
    expect(
      await readJsonCache({ redis, logger, key: 'bad-json', schema: sampleSchema }),
    ).toBeNull();

    client.values.set('bad-shape', JSON.stringify({ count: 'nope' }));
    expect(
      await readJsonCache({ redis, logger, key: 'bad-shape', schema: sampleSchema }),
    ).toBeNull();

    expect(lines.filter((l) => l.level === LEVEL.warn)).toHaveLength(2);
  });

  it('logs a warning and falls back gracefully on redis failures and timeouts', async () => {
    const { client, redis, logger, lines } = setup();
    client.mode = 'fail';

    expect(
      await readJsonCache({ redis, logger, key: 'k', schema: sampleSchema, timeoutMs: 20 }),
    ).toBeNull();
    await writeJsonCache({
      redis,
      logger,
      key: 'k',
      value: { count: 1 },
      ttlSeconds: 30,
      timeoutMs: 20,
    });
    await invalidateCache({ redis, logger, key: 'k', timeoutMs: 20 });

    client.mode = 'hang';
    expect(
      await readJsonCache({ redis, logger, key: 'k', schema: sampleSchema, timeoutMs: 15 }),
    ).toBeNull();
    await writeJsonCache({
      redis,
      logger,
      key: 'k',
      value: { count: 1 },
      ttlSeconds: 30,
      timeoutMs: 15,
    });
    await invalidateCache({ redis, logger, key: 'k', timeoutMs: 15 });

    expect(lines.filter((l) => l.level === LEVEL.warn)).toHaveLength(6);
  });

  describe('invalidateCacheByPrefix', () => {
    it('deletes matching keys across multiple scan cursors and leaves others intact', async () => {
      const { client, redis, logger } = setup();
      for (const key of [
        'mhp:articles:list:all:1:20',
        'mhp:articles:list:konstitutsiya:1:20',
        'mhp:articles:list:oila:1:20',
        'mhp:articles:list:mehnat:1:20',
        'mhp:articles:list:jinoyat:1:20',
        'mhp:articles:slug:konstitutsiya',
        'mhp:topics:list',
      ]) {
        client.values.set(key, '{}');
      }

      await invalidateCacheByPrefix({
        redis,
        logger,
        prefix: 'mhp:articles:list:',
        scanCount: 2,
      });

      expect([...client.values.keys()].sort()).toEqual([
        'mhp:articles:slug:konstitutsiya',
        'mhp:topics:list',
      ]);
      expect(client.calls.filter((c) => c.startsWith('scan:'))).toHaveLength(3);
      expect(client.calls.filter((c) => c.startsWith('unlink:'))).toHaveLength(3);
      expect(client.calls.some((c) => c.startsWith('del:'))).toBe(false);
    });

    it('stops at maxIterations and logs a warning without throwing', async () => {
      const { client, redis, logger, lines } = setup();
      for (let i = 1; i <= 5; i += 1) {
        client.values.set(`mhp:articles:list:${i}`, '{}');
      }

      await invalidateCacheByPrefix({
        redis,
        logger,
        prefix: 'mhp:articles:list:',
        scanCount: 1,
        maxIterations: 2,
      });

      expect(client.values.size).toBe(3);
      expect(lines.filter((l) => l.level === LEVEL.warn)).toHaveLength(1);
    });

    it('is a no-op when redis is null or not ready', async () => {
      const missing = setup({ redis: false });
      await invalidateCacheByPrefix({
        redis: missing.redis,
        logger: missing.logger,
        prefix: 'mhp:articles:list:',
      });

      const unready = setup({ ready: false });
      await invalidateCacheByPrefix({
        redis: unready.redis,
        logger: unready.logger,
        prefix: 'mhp:articles:list:',
      });
      expect(unready.client.calls).toEqual([]);
    });

    it('warns and never throws on redis failures or timeouts', async () => {
      const { client, redis, logger, lines } = setup();
      client.mode = 'fail';
      await invalidateCacheByPrefix({
        redis,
        logger,
        prefix: 'mhp:articles:list:',
        timeoutMs: 20,
      });

      client.mode = 'hang';
      await invalidateCacheByPrefix({
        redis,
        logger,
        prefix: 'mhp:articles:list:',
        timeoutMs: 15,
      });

      expect(lines.filter((l) => l.level === LEVEL.warn)).toHaveLength(2);
    });
  });
});
