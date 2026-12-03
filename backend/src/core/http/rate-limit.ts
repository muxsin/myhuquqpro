import { rateLimit } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import type { RedisHandle } from '../cache/redis.js';
import { FallbackRateLimitStore } from '../cache/rate-limit-store.js';
import type { Logger } from '../logger/logger.js';
import { AppError } from './app-error.js';

export type RateLimitOptions = {
  name: string;
  limit: number;
  windowMs: number;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createRateLimit(options: RateLimitOptions): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: new FallbackRateLimitStore({
      redis: options.redis,
      logger: options.logger,
      name: options.name,
    }),
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMITED', 'Too many requests. Try again later.'));
    },
  });
}
