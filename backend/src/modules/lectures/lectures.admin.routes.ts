import { Router } from 'express';
import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import {
  adminListLecturesQuerySchema,
  createLectureBodySchema,
  lectureIdParamsSchema,
  reorderLecturesBodySchema,
  updateLectureBodySchema,
} from './lectures.schema.js';
import type {
  AdminListLecturesQuery,
  CreateLectureBody,
  LectureIdParams,
  ReorderLecturesBody,
  UpdateLectureBody,
} from './lectures.schema.js';
import { createLecturesService } from './lectures.service.js';
import type { AdminActorContext } from './lectures.service.js';

export type AdminLecturesRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

function actorContext(req: Request): AdminActorContext {
  return { actorId: getAuthUser(req).id, ip: req.ip ?? null };
}

export function createAdminLecturesRouter(deps: AdminLecturesRouterDeps): Router {
  const service = createLecturesService(deps);

  const list: RequestHandler = async (req, res) => {
    res.status(200).json(await service.list(req.query as unknown as AdminListLecturesQuery));
  };
  const getById: RequestHandler = async (req, res) => {
    const { id } = req.params as LectureIdParams;
    res.status(200).json(await service.getById(id));
  };
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(req.body as CreateLectureBody, actorContext(req)));
  };
  const update: RequestHandler = async (req, res) => {
    const { id } = req.params as LectureIdParams;
    res
      .status(200)
      .json(await service.update(id, req.body as UpdateLectureBody, actorContext(req)));
  };
  const remove: RequestHandler = async (req, res) => {
    const { id } = req.params as LectureIdParams;
    res.status(200).json(await service.remove(id, actorContext(req)));
  };
  const reorder: RequestHandler = async (req, res) => {
    res.status(200).json(await service.reorder(req.body as ReorderLecturesBody, actorContext(req)));
  };

  const router = Router();
  router.get('/', validate({ query: adminListLecturesQuerySchema }), list);
  router.post('/reorder', validate({ body: reorderLecturesBodySchema }), reorder);
  router.get('/:id', validate({ params: lectureIdParamsSchema }), getById);
  router.post('/', validate({ body: createLectureBodySchema }), create);
  router.patch(
    '/:id',
    validate({ params: lectureIdParamsSchema, body: updateLectureBodySchema }),
    update,
  );
  router.delete('/:id', validate({ params: lectureIdParamsSchema }), remove);
  return router;
}
