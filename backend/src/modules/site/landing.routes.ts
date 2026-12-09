import { Router } from 'express';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { publicLandingParamsSchema } from './landing.schema.js';
import type { PublicLandingParams } from './landing.schema.js';
import { createLandingService } from './landing.service.js';

export type LandingRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export function createLandingRouter({ db, redis, logger }: LandingRouterDeps): Router {
  const service = createLandingService({ db, redis, logger });

  const router = Router();
  router.get('/', async (_req, res) => {
    const result = await service.list();
    res.status(200).json(result);
  });
  router.get('/:slug', validate({ params: publicLandingParamsSchema }), async (req, res) => {
    const { slug } = req.params as PublicLandingParams;
    const result = await service.getBySlug(slug);
    res.status(200).json(result);
  });
  return router;
}
