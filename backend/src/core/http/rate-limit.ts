import { rateLimit } from 'express-rate-limit';
import type { Options } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import type { RedisHandle } from '../cache/redis.js';
import { FallbackRateLimitStore } from '../cache/rate-limit-store.js';
import type { Logger } from '../logger/logger.js';
import { AppError } from './app-error.js';

export type RateLimitOptions = {
  name: string;
  limit: Options['limit'];
  windowMs: number;
  redis: RedisHandle | null;
  logger: Logger;
  store?: FallbackRateLimitStore;
  keyGenerator?: Options['keyGenerator'];
  skipSuccessfulRequests?: boolean;
};

export function createRateLimit(options: RateLimitOptions): RequestHandler {
  const store =
    options.store ??
    new FallbackRateLimitStore({
      redis: options.redis,
      logger: options.logger,
      name: options.name,
    });

  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store,
    ...(options.keyGenerator ? { keyGenerator: options.keyGenerator } : {}),
    ...(options.skipSuccessfulRequests !== undefined
      ? { skipSuccessfulRequests: options.skipSuccessfulRequests }
      : {}),
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMITED', 'Too many requests. Try again later.'));
    },
  });
}
