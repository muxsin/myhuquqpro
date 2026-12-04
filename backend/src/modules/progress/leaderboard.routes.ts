import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createLeaderboardController } from './leaderboard.controller.js';
import { leaderboardQuerySchema } from './leaderboard.schema.js';
import { createLeaderboardService } from './leaderboard.service.js';

export type LeaderboardRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  guards: AuthGuards;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createLeaderboardRouter({
  db,
  redis,
  logger,
  guards,
}: LeaderboardRouterDeps): Router {
  const service = createLeaderboardService({ db, redis, logger });
  const controller = createLeaderboardController(service);

  const router = Router();
  router.get(
    '/',
    noStore,
    guards.optionalAuth,
    validate({ query: leaderboardQuerySchema }),
    controller.getLeaderboard,
  );

  return router;
}
