import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import { DUEL_CREATE_RATE_LIMIT, DUEL_CREATE_RATE_WINDOW_MS } from '../../core/config/duels.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createDuelsController } from './duels.controller.js';
import {
  createDuelBodySchema,
  duelSlugParamsSchema,
  joinDuelBodySchema,
  myDuelsQuerySchema,
} from './duels.schema.js';
import { createDuelsService } from './duels.service.js';
import type { LiveDuelState } from './live/live.engine.js';
import type { LiveStateStore } from './live/live.state.js';

export type DuelsRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  guards: AuthGuards;
  now?: (() => Date) | undefined;
  liveStateStore?: LiveStateStore | undefined;
  onLiveDuelCreated?: ((state: LiveDuelState) => void | Promise<void>) | undefined;
  onLiveSeatJoined?: ((state: LiveDuelState) => void | Promise<void>) | undefined;
  onLiveDuelExpired?:
    ((duelId: string, userIds: readonly string[]) => void | Promise<void>) | undefined;
};

export type MyDuelsRouterDeps = {
  db: RootDatabase;
  guards: AuthGuards;
  now?: (() => Date) | undefined;
  liveStateStore?: LiveStateStore | undefined;
  onLiveDuelExpired?:
    ((duelId: string, userIds: readonly string[]) => void | Promise<void>) | undefined;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createDuelsRouter({
  db,
  redis,
  logger,
  guards,
  now,
  liveStateStore,
  onLiveDuelCreated,
  onLiveSeatJoined,
  onLiveDuelExpired,
}: DuelsRouterDeps): Router {
  const service = createDuelsService({
    db,
    logger,
    now,
    liveStateStore,
    onLiveDuelCreated,
    onLiveSeatJoined,
    onLiveDuelExpired,
  });
  const controller = createDuelsController(service);

  const createLimiter = createRateLimit({
    name: 'duel-create',
    limit: DUEL_CREATE_RATE_LIMIT,
    windowMs: DUEL_CREATE_RATE_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => `user:${getAuthUser(req).id}`,
  });

  const router = Router();
  router.use(noStore);
  router.use(guards.requireAuth);

  router.post('/', createLimiter, validate({ body: createDuelBodySchema }), controller.create);
  router.get('/:slug', validate({ params: duelSlugParamsSchema }), controller.getBySlug);
  router.post(
    '/:slug/join',
    validate({ params: duelSlugParamsSchema, body: joinDuelBodySchema }),
    controller.join,
  );

  return router;
}

export function createMyDuelsRouter({
  db,
  guards,
  now,
  liveStateStore,
  onLiveDuelExpired,
}: MyDuelsRouterDeps): Router {
  const service = createDuelsService({ db, now, liveStateStore, onLiveDuelExpired });
  const controller = createDuelsController(service);

  const router = Router();
  router.use(noStore);
  router.use(guards.requireAuth);

  router.get('/', validate({ query: myDuelsQuerySchema }), controller.listMine);

  return router;
}
