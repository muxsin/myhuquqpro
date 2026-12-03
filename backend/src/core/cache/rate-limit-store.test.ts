import type { Options } from 'express-rate-limit';
import { afterEach, describe, expect, it } from 'vitest';
import { FakeRedisClient, fakeRedisHandle } from '../../../tests/helpers/fake-redis.js';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { FallbackRateLimitStore } from './rate-limit-store.js';
import { TimeoutError, withTimeout } from './with-timeout.js';

const stores: FallbackRateLimitStore[] = [];

function setup(options: { ready?: boolean; redis?: boolean } = {}) {
  const client = new FakeRedisClient();
  const captured = captureLogger();
  const store = new FallbackRateLimitStore({
    redis: options.redis === false ? null : fakeRedisHandle(client, options.ready ?? true),
    logger: captured.logger,
    name: 'test',
    timeoutMs: 20,
  });
  store.init({ windowMs: 60_000 } as Options);
  stores.push(store);
  return { client, store, ...captured };
}

afterEach(() => {
  for (const store of stores.splice(0)) store.shutdown();
});

describe('FallbackRateLimitStore', () => {
  it('counts in redis with a prefixed key and the window as ttl', async () => {
    const { client, store } = setup();
    const before = Date.now();
    await store.increment('1.2.3.4');
    const second = await store.increment('1.2.3.4');
    expect(second.totalHits).toBe(2);
    expect(client.counters.get('mhp:rl:test:1.2.3.4')).toBe(2);
    expect(second.resetTime!.getTime()).toBeGreaterThanOrEqual(before + 60_000);
  });

  it('decrements and resets in redis', async () => {
    const { client, store } = setup();
    await store.increment('k');
    await store.increment('k');
    await store.decrement('k');
    expect(client.counters.get('mhp:rl:test:k')).toBe(1);
    await store.resetKey('k');
    expect(client.counters.has('mhp:rl:test:k')).toBe(false);
  });

  it('uses memory when there is no redis', async () => {
    const { store } = setup({ redis: false });
    await store.increment('k');
    expect((await store.increment('k')).totalHits).toBe(2);
    await store.decrement('k');
    expect((await store.increment('k')).totalHits).toBe(2);
    await store.resetKey('k');
    expect((await store.increment('k')).totalHits).toBe(1);
  });

  it('uses memory while redis is not ready, without calling it', async () => {
    const { client, store } = setup({ ready: false });
    expect((await store.increment('k')).totalHits).toBe(1);
    expect(client.calls).toEqual([]);
  });

  it('falls back to memory and warns when redis fails', async () => {
    const { client, store, lines } = setup();
    client.mode = 'fail';
    expect((await store.increment('k')).totalHits).toBe(1);
    expect((await store.increment('k')).totalHits).toBe(2);
    await store.decrement('k');
    await store.resetKey('k');
    expect(lines.filter((l) => l.level === LEVEL.warn).length).toBe(4);
  });

  it('falls back to memory when redis is slower than the timeout', async () => {
    const { client, store } = setup();
    client.mode = 'hang';
    const started = Date.now();
    expect((await store.increment('k')).totalHits).toBe(1);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('falls back when redis returns an unexpected reply', async () => {
    const { client, store, lines } = setup();
    client.eval = () => Promise.resolve('nonsense');
    expect((await store.increment('k')).totalHits).toBe(1);
    expect(lines.some((l) => l.msg === 'rate limit store fell back to memory')).toBe(true);
  });

  it('is not marked as local so a shared store is not double counted', () => {
    expect(setup().store.localKeys).toBe(false);
  });
});

describe('withTimeout', () => {
  it('resolves fast promises and rejects slow ones', async () => {
    expect(await withTimeout(Promise.resolve(1), 10)).toBe(1);
    await expect(withTimeout(new Promise(() => undefined), 5)).rejects.toBeInstanceOf(TimeoutError);
  });
});
