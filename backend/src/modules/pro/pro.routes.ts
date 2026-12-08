import { Router } from 'express';
import type { RequestHandler } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import type { AuthGuards } from '../../core/auth/guards.js';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  PRO_BUY_RATE_LIMIT,
  PRO_REDEEM_RATE_LIMIT,
  PRO_REDEEM_RATE_WINDOW_MS,
  RATE_LIMIT_WINDOW_MS,
} from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createProController } from './pro.controller.js';
import { buyProWithCoinsBodySchema, redeemProBodySchema } from './pro.schema.js';
import { createProService } from './pro.service.js';

export type ProRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  guards: AuthGuards;
  now?: (() => Date) | undefined;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createProRouter({ db, redis, logger, guards, now }: ProRouterDeps): Router {
  const service = createProService({ db, now });
  const controller = createProController(service);

  const redeemUserLimiter = createRateLimit({
    name: 'pro-redeem-user',
    limit: PRO_REDEEM_RATE_LIMIT,
    windowMs: PRO_REDEEM_RATE_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => `user:${getAuthUser(req).id}`,
  });

  const redeemIpLimiter = createRateLimit({
    name: 'pro-redeem-ip',
    limit: PRO_REDEEM_RATE_LIMIT,
    windowMs: PRO_REDEEM_RATE_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip ?? '0.0.0.0')}`,
  });

  const buyLimiter = createRateLimit({
    name: 'pro-buy-coins',
    limit: PRO_BUY_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => `user:${getAuthUser(req).id}`,
  });

  const router = Router();
  router.use(noStore);
  router.use(guards.requireAuth);

  router.post(
    '/redeem',
    redeemUserLimiter,
    redeemIpLimiter,
    validate({ body: redeemProBodySchema }),
    controller.redeem,
  );

  router.post(
    '/buy-with-coins',
    buyLimiter,
    validate({ body: buyProWithCoinsBodySchema }),
    controller.buyWithCoins,
  );

  return router;
}
