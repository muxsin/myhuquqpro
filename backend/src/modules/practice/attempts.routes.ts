import { Router } from 'express';
import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import type { AttemptPolicy, AttemptRewardsHook } from '../../core/attempts/policy.js';
import { readCookie } from '../../core/auth/cookies.js';
import type { AuthGuards } from '../../core/auth/guards.js';
import { hashToken } from '../../core/auth/tokens.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  ATTEMPT_ANSWER_RATE_LIMIT,
  ATTEMPT_CREATE_RATE_LIMIT,
  GUEST_COOKIE_NAME,
  RATE_LIMIT_WINDOW_MS,
} from '../../core/config/constants.js';
import type { Env } from '../../core/config/env.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createAttemptsController } from './attempts.controller.js';
import {
  attemptIdParamsSchema,
  createAttemptBodySchema,
  submitAnswerBodySchema,
  toggleFlagBodySchema,
} from './attempts.schema.js';
import { createAttemptsService } from './attempts.service.js';

export type AttemptsRouterDeps = {
  db: RootDatabase;
  env: Pick<Env, 'COOKIE_SECURE'>;
  redis: RedisHandle | null;
  logger: Logger;
  guards: AuthGuards;
  policies: readonly AttemptPolicy[];
  rewardsHook: AttemptRewardsHook;
  now?: (() => Date) | undefined;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

function attemptRateLimitKey(req: Request): string {
  if (req.user) return `user:${req.user.id}`;
  const guestToken = readCookie(req, GUEST_COOKIE_NAME);
  if (guestToken) return `guest:${hashToken(guestToken)}`;
  return `ip:${ipKeyGenerator(req.ip ?? '0.0.0.0')}`;
}

export function createAttemptsRouter({
  db,
  env,
  redis,
  logger,
  guards,
  policies,
  rewardsHook,
  now,
}: AttemptsRouterDeps): Router {
  const service = createAttemptsService({
    db,
    policies,
    rewardsHook,
    now,
  });
  const controller = createAttemptsController({
    service,
    cookieSecure: env.COOKIE_SECURE,
  });

  const createLimiter = createRateLimit({
    name: 'attempt-create',
    limit: ATTEMPT_CREATE_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: attemptRateLimitKey,
  });

  const answerLimiter = createRateLimit({
    name: 'attempt-answer',
    limit: ATTEMPT_ANSWER_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: attemptRateLimitKey,
  });

  const router = Router();
  router.use(noStore);
  router.use(guards.optionalAuth);

  router.post('/', createLimiter, validate({ body: createAttemptBodySchema }), controller.create);
  router.get('/active', controller.getActive);
  router.get('/:id', validate({ params: attemptIdParamsSchema }), controller.getById);
  router.post(
    '/:id/answers',
    answerLimiter,
    validate({ params: attemptIdParamsSchema, body: submitAnswerBodySchema }),
    controller.submitAnswer,
  );
  router.post(
    '/:id/flag',
    validate({ params: attemptIdParamsSchema, body: toggleFlagBodySchema }),
    controller.toggleFlag,
  );
  router.post('/:id/finish', validate({ params: attemptIdParamsSchema }), controller.finish);

  return router;
}
