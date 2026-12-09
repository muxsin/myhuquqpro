import { Router } from 'express';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import { createProAdminController } from './pro.admin.controller.js';
import {
  adminCreateProCodeBodySchema,
  adminIdParamsSchema,
  adminListProCodesQuerySchema,
} from './pro.admin.schema.js';
import { createProAdminService } from './pro.admin.service.js';

export type AdminProCodesRouterDeps = {
  db: RootDatabase;
  now?: (() => Date) | undefined;
};

export function createAdminProCodesRouter({ db, now }: AdminProCodesRouterDeps): Router {
  const controller = createProAdminController(createProAdminService({ db, now }));

  const router = Router();
  router.get('/', validate({ query: adminListProCodesQuerySchema }), controller.listCodes);
  router.post('/', validate({ body: adminCreateProCodeBodySchema }), controller.createCode);
  router.post('/:id/revoke', validate({ params: adminIdParamsSchema }), controller.revokeCode);

  return router;
}
