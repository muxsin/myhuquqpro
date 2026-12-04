import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthGuards } from '../../core/auth/guards.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import { createUsersController } from './users.controller.js';
import { updateMeBodySchema } from './users.schema.js';
import { createUsersService } from './users.service.js';

export type UsersRouterDeps = {
  db: RootDatabase;
  guards: AuthGuards;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createUsersRouter({ db, guards }: UsersRouterDeps): Router {
  const service = createUsersService({ db });
  const controller = createUsersController(service);

  const router = Router();
  router.get('/auth/me', noStore, guards.requireAuth, controller.getMe);
  router.patch(
    '/me',
    noStore,
    guards.requireAuth,
    validate({ body: updateMeBodySchema }),
    controller.updateMe,
  );

  return router;
}
