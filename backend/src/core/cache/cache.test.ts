import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { createCache } from './cache.js';

const itemSchema = z.object({ count: z.number().int() });

function setup(
  options: {
    ready?: boolean;
    redis?: boolean;
    timeoutMs?: number;
    scanCount?: number;
    maxIterations?: number;
  } = {},
) {
  const client = new FakeRedisClient();
  const captured = captureLogger();
  const redis = options.redis === false ? null : fakeRedisHandle(client, options.ready ?? true);
  const cache = createCache({
    redis,
    logger: captured.logger,
    timeoutMs: options.timeoutMs,
    scanCount: options.scanCount,
    maxIterations: options.maxIterations,
  });
  return { client, cache, ...captured };
}

describe('createCache', () => {
  it('returns cached value on hit without invoking fn', async () => {
    const { client, cache } = setup();
    client.values.set('mhp:topics:list', JSON.stringify({ count: 7 }));
    const fn = vi.fn().mockResolvedValue({ count: 99 });

    const result = await cache.getOrSet({
      key: 'mhp:topics:list',
      ttlSeconds: 300,
      schema: itemSchema,
      fn,
    });

    expect(result).toEqual({ count: 7 });
    expect(fn).not.toHaveBeenCalled();
    expect(client.calls).toEqual(['get:mhp:topics:list']);
  });

  it('handles falsy cached values such as 0 without treating them as misses', async () => {
    const { client, cache } = setup();
    client.values.set('mhp:test:zero', JSON.stringify(0));
    const fn = vi.fn().mockResolvedValue(42);

    const result = await cache.getOrSet({
      key: 'mhp:test:zero',
      ttlSeconds: 60,
      schema: z.number().int(),
      fn,
    });

    expect(result).toBe(0);
    expect(fn).not.toHaveBeenCalled();
  });

  it('computes value via fn on miss and stores it with TTL', async () => {
    const { client, cache } = setup();
    const fn = vi.fn().mockResolvedValue({ count: 12 });

    const result = await cache.getOrSet({
      key: 'mhp:topics:list',
      ttlSeconds: 300,
      schema: itemSchema,
      fn,
    });

    expect(result).toEqual({ count: 12 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(client.values.get('mhp:topics:list')).toBe(JSON.stringify({ count: 12 }));
    expect(client.ttlExArgs.get('mhp:topics:list')).toBe(300);
  });

  it('falls back to fn on Zod mismatch or corrupt JSON and refreshes cache', async () => {
    const { client, cache, lines } = setup();
    client.values.set('mhp:test:bad-shape', JSON.stringify({ count: 'wrong' }));
    client.values.set('mhp:test:bad-json', '{broken');

    const first = await cache.getOrSet({
      key: 'mhp:test:bad-shape',
      ttlSeconds: 60,
      schema: itemSchema,
      fn: () => Promise.resolve({ count: 1 }),
    });
    const second = await cache.getOrSet({
      key: 'mhp:test:bad-json',
      ttlSeconds: 60,
      schema: itemSchema,
      fn: () => Promise.resolve({ count: 2 }),
    });

    expect(first).toEqual({ count: 1 });
    expect(second).toEqual({ count: 2 });
    expect(client.values.get('mhp:test:bad-shape')).toBe(JSON.stringify({ count: 1 }));
    expect(client.values.get('mhp:test:bad-json')).toBe(JSON.stringify({ count: 2 }));
    expect(lines.filter((l) => l.level === LEVEL.warn)).toHaveLength(2);
  });

  it('skips caching when shouldCache is false or predicate returns false', async () => {
    const { client, cache } = setup();

    const first = await cache.getOrSet({
      key: 'mhp:articles:list:all:2:20',
      ttlSeconds: 600,
      schema: itemSchema,
      fn: () => Promise.resolve({ count: 0 }),
      shouldCache: false,
    });
    expect(first).toEqual({ count: 0 });
    expect(client.values.has('mhp:articles:list:all:2:20')).toBe(false);

    const second = await cache.getOrSet({
      key: 'mhp:articles:list:all:3:20',
      ttlSeconds: 600,
      schema: itemSchema,
      fn: () => Promise.resolve({ count: 0 }),
      shouldCache: (val) => val.count > 0,
    });
    expect(second).toEqual({ count: 0 });
    expect(client.values.has('mhp:articles:list:all:3:20')).toBe(false);

    const third = await cache.getOrSet({
      key: 'mhp:articles:list:all:1:20',
      ttlSeconds: 600,
      schema: itemSchema,
      fn: () => Promise.resolve({ count: 5 }),
      shouldCache: (val) => val.count > 0,
    });
    expect(third).toEqual({ count: 5 });
    expect(client.values.get('mhp:articles:list:all:1:20')).toBe(JSON.stringify({ count: 5 }));
  });

  it('propagates fn errors without writing to cache', async () => {
    const { client, cache } = setup();

    await expect(
      cache.getOrSet({
        key: 'mhp:articles:slug:missing',
        ttlSeconds: 600,
        schema: itemSchema,
        fn: () => Promise.reject(new Error('not found')),
      }),
    ).rejects.toThrow('not found');

    expect(client.values.has('mhp:articles:slug:missing')).toBe(false);
    expect(client.calls).toEqual(['get:mhp:articles:slug:missing']);
  });

  it('falls back to fn without throwing when Redis is null or not ready', async () => {
    const missing = setup({ redis: false });
    expect(
      await missing.cache.getOrSet({
        key: 'mhp:topics:list',
        ttlSeconds: 300,
        schema: itemSchema,
        fn: () => Promise.resolve({ count: 3 }),
      }),
    ).toEqual({ count: 3 });
    await missing.cache.invalidateKey('mhp:topics:list');
    await missing.cache.invalidate('mhp:topics:');

    const unready = setup({ ready: false });
    expect(
      await unready.cache.getOrSet({
        key: 'mhp:topics:list',
        ttlSeconds: 300,
        schema: itemSchema,
        fn: () => Promise.resolve({ count: 4 }),
      }),
    ).toEqual({ count: 4 });
    await unready.cache.invalidateKey('mhp:topics:list');
    await unready.cache.invalidate('mhp:topics:');
    expect(unready.client.calls).toEqual([]);
  });

  it('falls back to fn without throwing when Redis fails or hangs past timeout', async () => {
    const { client, cache, lines } = setup({ timeoutMs: 15 });

    client.mode = 'fail';
    expect(
      await cache.getOrSet({
        key: 'mhp:topics:list',
        ttlSeconds: 300,
        schema: itemSchema,
        fn: () => Promise.resolve({ count: 5 }),
      }),
    ).toEqual({ count: 5 });
    await cache.invalidateKey('mhp:topics:list');
    await cache.invalidate('mhp:topics:');

    client.mode = 'hang';
    expect(
      await cache.getOrSet({
        key: 'mhp:topics:list',
        ttlSeconds: 300,
        schema: itemSchema,
        fn: () => Promise.resolve({ count: 6 }),
      }),
    ).toEqual({ count: 6 });
    await cache.invalidateKey('mhp:topics:list');
    await cache.invalidate('mhp:topics:');

    expect(lines.filter((l) => l.level === LEVEL.warn)).toHaveLength(8);
  });

  it('invalidates a single key with UNLINK and leaves other keys intact', async () => {
    const { client, cache } = setup();
    client.values.set('mhp:shop:list', '{"items":[]}');
    client.values.set('mhp:topics:list', '{"topics":[]}');

    await cache.invalidateKey('mhp:shop:list');

    expect(client.values.has('mhp:shop:list')).toBe(false);
    expect(client.values.has('mhp:topics:list')).toBe(true);
    expect(client.calls).toEqual(['unlink:mhp:shop:list']);
  });

  it('invalidates matching keys across multiple SCAN pages using UNLINK and never KEYS', async () => {
    const { client, cache } = setup({ scanCount: 2 });
    for (const key of [
      'mhp:articles:list:all:1:20',
      'mhp:articles:list:oila:1:20',
      'mhp:articles:list:mehnat:1:20',
      'mhp:articles:list:jinoyat:1:20',
      'mhp:articles:list:fuqarolik:1:20',
      'mhp:articles:slug:konstitutsiya',
      'mhp:duel:live-1',
    ]) {
      client.values.set(key, '{}');
    }

    await cache.invalidate('mhp:articles:list:');

    expect([...client.values.keys()].sort()).toEqual([
      'mhp:articles:slug:konstitutsiya',
      'mhp:duel:live-1',
    ]);
    expect(client.calls.filter((c) => c.startsWith('scan:'))).toHaveLength(3);
    expect(client.calls.filter((c) => c.startsWith('unlink:'))).toHaveLength(3);
    expect(client.calls.some((c) => c.startsWith('del:'))).toBe(false);

    await cache.invalidate('mhp:articles:list:');
    expect(client.calls.filter((c) => c.startsWith('unlink:'))).toHaveLength(3);
  });

  it('logs a warning and stops without throwing when prefix invalidation hits scan cap', async () => {
    const { client, cache, lines } = setup();
    for (let i = 1; i <= 5; i += 1) {
      client.values.set(`mhp:search:uz:q${i}`, '{}');
    }

    await cache.invalidate('mhp:search:', { scanCount: 1, maxIterations: 2 });

    expect(client.values.size).toBe(3);
    expect(lines.filter((l) => l.level === LEVEL.warn)).toHaveLength(1);
  });

  it('refuses empty keys/prefixes and protects mhp:duel: state from reads or eviction', async () => {
    const { client, cache } = setup();
    client.values.set('mhp:duel:room-1', '{"status":"in_progress"}');
    client.values.set('mhp:duel:user:u1', 'room-1');

    for (const badPrefix of [
      '',
      '   ',
      'mhp:duel:',
      'mhp:duel:room-1',
      'mhp:duel:user:',
      'mhp:duel',
      'mhp:',
    ]) {
      await expect(cache.invalidate(badPrefix)).rejects.toThrow();
    }

    await expect(cache.invalidateKey('')).rejects.toThrow();
    await expect(cache.invalidateKey('mhp:duel:room-1')).rejects.toThrow();
    await expect(
      cache.getOrSet({
        key: '',
        ttlSeconds: 60,
        schema: itemSchema,
        fn: () => Promise.resolve({ count: 1 }),
      }),
    ).rejects.toThrow();
    await expect(
      cache.getOrSet({
        key: 'mhp:duel:room-1',
        ttlSeconds: 60,
        schema: itemSchema,
        fn: () => Promise.resolve({ count: 1 }),
      }),
    ).rejects.toThrow();

    expect(client.calls).toEqual([]);
    expect(client.values.has('mhp:duel:room-1')).toBe(true);
    expect(client.values.has('mhp:duel:user:u1')).toBe(true);
  });
});
