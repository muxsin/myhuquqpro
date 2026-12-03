import { describe, expect, it, vi } from 'vitest';
import { FakeRedisClient } from '../../../tests/helpers/fake-redis.js';
import { captureLogger, LEVEL } from '../../../tests/helpers/capture-logger.js';
import { REDIS_RETRY_MAX_MS } from '../config/constants.js';
import { createRedis, redisOptions, redisRetryDelay } from './redis.js';

function setup() {
  const client = new FakeRedisClient();
  const captured = captureLogger();
  const factory = vi.fn(() => client);
  const handle = createRedis({ url: 'redis://127.0.0.1:6379', logger: captured.logger, factory });
  return { client, handle, factory, ...captured };
}

describe('redis options', () => {
  it('fails commands fast instead of queueing them while offline', () => {
    expect(redisOptions()).toMatchObject({ enableOfflineQueue: false, maxRetriesPerRequest: 1 });
  });

  it('backs off reconnects up to a cap', () => {
    expect(redisRetryDelay(1)).toBeLessThan(redisRetryDelay(2));
    expect(redisRetryDelay(1000)).toBe(REDIS_RETRY_MAX_MS);
  });
});

describe('createRedis', () => {
  it('passes the url and options to the client factory', () => {
    const { factory } = setup();
    expect(factory).toHaveBeenCalledWith('redis://127.0.0.1:6379', redisOptions());
  });

  it('is not ready until the client connects', async () => {
    const { client, handle } = setup();
    expect(handle.isReady()).toBe(false);
    expect(await handle.ping()).toBe(false);
    expect(client.calls).not.toContain('ping');
    client.connect();
    expect(handle.isReady()).toBe(true);
    expect(await handle.ping()).toBe(true);
  });

  it('reports a failing or slow ping as down', async () => {
    const { client, handle } = setup();
    client.connect();
    client.mode = 'fail';
    expect(await handle.ping()).toBe(false);
    client.mode = 'hang';
    expect(await handle.ping()).toBe(false);
  });

  it('logs the outage once and recovers when the client reconnects', () => {
    const { client, handle, lines } = setup();
    client.connect();
    client.drop();
    client.drop();
    expect(handle.isReady()).toBe(false);
    const warnings = lines.filter((l) => l.level === LEVEL.warn);
    expect(warnings.map((l) => l.msg)).toEqual([
      'redis disconnected, reconnecting in the background',
      'redis unavailable, continuing without it',
    ]);
    client.connect();
    expect(handle.isReady()).toBe(true);
    client.drop();
    expect(lines.filter((l) => l.msg === 'redis unavailable, continuing without it')).toHaveLength(
      2,
    );
  });

  it('quits on close', async () => {
    const { client, handle } = setup();
    client.connect();
    await handle.close();
    expect(client.calls).toContain('quit');
    expect(client.calls).not.toContain('disconnect');
    expect(handle.isReady()).toBe(false);
  });

  it('disconnects when quit fails or hangs', async () => {
    const failing = setup();
    failing.client.quitMode = 'fail';
    await failing.handle.close();
    expect(failing.client.calls).toContain('disconnect');

    const hanging = setup();
    hanging.client.quitMode = 'hang';
    await hanging.handle.close();
    expect(hanging.client.calls).toContain('disconnect');
  });

  it('does nothing when already closed', async () => {
    const { client, handle } = setup();
    client.status = 'end';
    await handle.close();
    expect(client.calls).toEqual([]);
  });
});
