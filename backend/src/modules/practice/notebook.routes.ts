import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import { createNotebookController } from './notebook.controller.js';
import {
  notebookDeleteQuerySchema,
  notebookGetQuerySchema,
  notebookQuestionParamsSchema,
} from './notebook.schema.js';
import { createNotebookService } from './notebook.service.js';

export type NotebookRouterDeps = {
  db: RootDatabase;
  guards: AuthGuards;
  now?: (() => Date) | undefined;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createNotebookRouter({ db, guards, now }: NotebookRouterDeps): Router {
  const service = createNotebookService({ db, now });
  const controller = createNotebookController(service);

  const router = Router();
  router.use(noStore);
  router.use(guards.requireAuth);

  router.get('/', validate({ query: notebookGetQuerySchema }), controller.list);
  router.put(
    '/saved/:questionId',
    validate({ params: notebookQuestionParamsSchema }),
    controller.saveQuestion,
  );
  router.delete(
    '/saved/:questionId',
    validate({ params: notebookQuestionParamsSchema }),
    controller.unsaveQuestion,
  );
  router.delete(
    '/wrong/:questionId',
    validate({ params: notebookQuestionParamsSchema }),
    controller.removeWrongQuestion,
  );
  router.delete('/', validate({ query: notebookDeleteQuerySchema }), controller.clearTab);

  return router;
}
