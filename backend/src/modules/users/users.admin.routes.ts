import { Router } from 'express';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { adminSetUserProBodySchema } from '../pro/pro.admin.schema.js';
import { createProAdminGrantService } from '../pro/pro.admin-grant.service.js';
import { createUsersAdminController } from './users.admin.controller.js';
import { adminListUsersQuerySchema, adminUserIdParamsSchema } from './users.admin.schema.js';
import { createUsersAdminService } from './users.admin.service.js';
import type { OnUserBlocked } from './users.admin.service.js';

export type AdminUsersRouterDeps = {
  db: RootDatabase;
  logger: Logger;
  now?: (() => Date) | undefined;
  onUserBlocked?: OnUserBlocked | undefined;
};

export function createAdminUsersRouter({
  db,
  logger,
  now,
  onUserBlocked,
}: AdminUsersRouterDeps): Router {
  const controller = createUsersAdminController(
    createUsersAdminService({ db, now, onUserBlocked, logger }),
    createProAdminGrantService({ db, now }),
  );

  const router = Router();
  router.get('/', validate({ query: adminListUsersQuerySchema }), controller.list);
  router.post('/:id/block', validate({ params: adminUserIdParamsSchema }), controller.block);
  router.post('/:id/unblock', validate({ params: adminUserIdParamsSchema }), controller.unblock);
  router.post(
    '/:id/pro',
    validate({ params: adminUserIdParamsSchema, body: adminSetUserProBodySchema }),
    controller.setPro,
  );

  return router;
}
