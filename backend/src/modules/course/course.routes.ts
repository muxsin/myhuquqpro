import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createCourseController } from './course.controller.js';
import { courseTopicParamsSchema } from './course.schema.js';
import { createCourseService } from './course.service.js';

export type CourseRouterDeps = {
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

export function createCourseRouter({ db, redis, logger, guards, now }: CourseRouterDeps): Router {
  const service = createCourseService({ db, redis, logger, now });
  const controller = createCourseController(service);

  const router = Router();
  router.use(noStore);

  router.get('/', guards.optionalAuth, controller.listCourse);
  router.get(
    '/:topicId',
    guards.optionalAuth,
    validate({ params: courseTopicParamsSchema }),
    controller.getWorkspace,
  );
  router.post(
    '/:topicId/read',
    guards.requireAuth,
    validate({ params: courseTopicParamsSchema }),
    controller.markRead,
  );

  return router;
}
