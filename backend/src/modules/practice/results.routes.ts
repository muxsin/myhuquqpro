import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import { createResultsController } from './results.controller.js';
import { resultsQuerySchema } from './results.schema.js';
import { createResultsService } from './results.service.js';

export type ResultsRouterDeps = {
  db: RootDatabase;
  guards: AuthGuards;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createResultsRouter({ db, guards }: ResultsRouterDeps): Router {
  const service = createResultsService({ db });
  const controller = createResultsController(service);

  const router = Router();
  router.use(noStore);
  router.use(guards.requireAuth);

  router.get('/', validate({ query: resultsQuerySchema }), controller.list);

  return router;
}
