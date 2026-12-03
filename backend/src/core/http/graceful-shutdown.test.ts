import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../tests/helpers/capture-logger.js';
import { createShutdown } from './graceful-shutdown.js';
import type { ClosableServer, Closer } from './graceful-shutdown.js';

function server(error?: Error): ClosableServer & { closed: boolean } {
  const s = {
    closed: false,
    close: (callback: (error?: Error) => void) => {
      s.closed = true;
      callback(error);
    },
  };
  return s;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('graceful shutdown', () => {
  it('closes http first, then every closer, and exits 0', async () => {
    const order: string[] = [];
    const http = server();
    const closers: Closer[] = [
      { name: 'redis', close: () => Promise.resolve(void order.push('redis')) },
      { name: 'db', close: () => Promise.resolve(void order.push('db')) },
    ];
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: http,
      closers,
      logger: captureLogger().logger,
      timeoutMs: 1000,
      exit,
    });
    await shutdown('SIGTERM');
    expect(http.closed).toBe(true);
    expect(order).toEqual(['redis', 'db']);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('keeps closing after a failed step and exits 1', async () => {
    const { logger, lines } = captureLogger();
    const db = vi.fn(() => Promise.resolve());
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: server(new Error('not running')),
      closers: [{ name: 'db', close: db }],
      logger,
      timeoutMs: 1000,
      exit,
    });
    await shutdown('SIGINT');
    expect(db).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
    expect(lines.some((l) => l['step'] === 'http')).toBe(true);
  });

  it.each(['uncaughtException', 'unhandledRejection'])(
    'exits 1 after %s even when every step succeeds',
    async (reason) => {
      const exit = vi.fn();
      const db = vi.fn(() => Promise.resolve());
      const shutdown = createShutdown({
        server: server(),
        closers: [{ name: 'db', close: db }],
        logger: captureLogger().logger,
        timeoutMs: 1000,
        exit,
      });
      await shutdown(reason);
      expect(db).toHaveBeenCalled();
      expect(exit).toHaveBeenCalledWith(1);
    },
  );

  it('runs only once', async () => {
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: server(),
      closers: [],
      logger: captureLogger().logger,
      timeoutMs: 1000,
      exit,
    });
    await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('forces exit 1 when a step hangs past the timeout', async () => {
    vi.useFakeTimers();
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: server(),
      closers: [{ name: 'stuck', close: () => new Promise<void>(() => undefined) }],
      logger: captureLogger().logger,
      timeoutMs: 500,
      exit,
    });
    void shutdown('SIGTERM');
    await vi.advanceTimersByTimeAsync(500);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
