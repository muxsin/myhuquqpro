import express, { Router } from 'express';
import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  QUESTION_IMPORT_DRY_RUN_RATE_LIMIT,
  QUESTION_IMPORT_JSON_LIMIT,
  QUESTION_IMPORT_RATE_LIMIT,
  QUESTION_IMPORT_RATE_WINDOW_MS,
} from '../../core/config/questions.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { createQuestionsController } from './questions.controller.js';
import {
  adminListQuestionsQuerySchema,
  createQuestionBodySchema,
  exportQuestionsQuerySchema,
  importQuestionsBodySchema,
  importQuestionsQuerySchema,
  questionIdParamsSchema,
  updateQuestionBodySchema,
} from './questions.schema.js';
import type { ImportQuestionsQuery } from './questions.schema.js';
import { createQuestionsService } from './questions.service.js';

export type AdminQuestionsRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
  now?: (() => Date) | undefined;
};

export function createAdminQuestionsRouter({
  db,
  redis,
  logger,
  revalidator,
  now,
}: AdminQuestionsRouterDeps): Router {
  const service = createQuestionsService({ db, redis, logger, revalidator, now });
  const controller = createQuestionsController(service);

  const limiterFor = (name: string, limit: number): RequestHandler =>
    createRateLimit({
      name,
      limit,
      windowMs: QUESTION_IMPORT_RATE_WINDOW_MS,
      redis,
      logger,
      keyGenerator: (req) => `admin:${getAuthUser(req).id}`,
    });
  const importLimiter = limiterFor('admin-questions-import', QUESTION_IMPORT_RATE_LIMIT);
  const dryRunLimiter = limiterFor(
    'admin-questions-import-dry',
    QUESTION_IMPORT_DRY_RUN_RATE_LIMIT,
  );
  const importLimit: RequestHandler = (req, res, next) => {
    const { dryRun } = req.query as unknown as ImportQuestionsQuery;
    (dryRun ? dryRunLimiter : importLimiter)(req, res, next);
  };
  const importJsonBody: RequestHandler = express.json({ limit: QUESTION_IMPORT_JSON_LIMIT });

  const router = Router();

  router.get('/', validate({ query: adminListQuestionsQuerySchema }), controller.list);
  router.get('/export', validate({ query: exportQuestionsQuerySchema }), controller.exportAll);
  router.post(
    '/import',
    validate({ query: importQuestionsQuerySchema }),
    importLimit,
    importJsonBody,
    validate({ body: importQuestionsBodySchema }),
    controller.importAll,
  );
  router.get('/:id', validate({ params: questionIdParamsSchema }), controller.getById);
  router.post('/', validate({ body: createQuestionBodySchema }), controller.create);
  router.patch(
    '/:id',
    validate({ params: questionIdParamsSchema, body: updateQuestionBodySchema }),
    controller.update,
  );
  router.delete('/:id', validate({ params: questionIdParamsSchema }), controller.remove);

  return router;
}
