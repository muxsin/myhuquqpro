import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import type { AppDeps } from '../../src/app.js';
import type { RedisHandle } from '../../src/core/cache/redis.js';
import { captureLogger } from './capture-logger.js';
import type { CapturedLogger } from './capture-logger.js';

export type TestApp = { app: Express } & CapturedLogger;

export function buildTestApp(
  options: { redis?: RedisHandle | null; env?: Partial<AppDeps['env']> } = {},
): TestApp {
  const captured = captureLogger();
  const app = createApp({
    env: { TRUST_PROXY: 0, RATE_LIMIT_PER_MINUTE: 1000, ...options.env },
    logger: captured.logger,
    redis: options.redis ?? null,
  });
  return { app, ...captured };
}
