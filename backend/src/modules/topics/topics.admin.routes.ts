import { Router } from 'express';
import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import {
  createTopicBodySchema,
  topicIdParamsSchema,
  updateTopicBodySchema,
} from './topics.admin.schema.js';
import type { CreateTopicBody, TopicIdParams, UpdateTopicBody } from './topics.admin.schema.js';
import { createAdminTopicsService } from './topics.admin.service.js';
import type { AdminActorContext } from './topics.admin.service.js';

export type AdminTopicsRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

function actorContext(req: Request): AdminActorContext {
  return { actorId: getAuthUser(req).id, ip: req.ip ?? null };
}

export function createAdminTopicsRouter(deps: AdminTopicsRouterDeps): Router {
  const service = createAdminTopicsService(deps);

  const list: RequestHandler = async (_req, res) => {
    res.status(200).json(await service.list());
  };
  const getById: RequestHandler = async (req, res) => {
    const { id } = req.params as TopicIdParams;
    res.status(200).json(await service.getById(id));
  };
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(req.body as CreateTopicBody, actorContext(req)));
  };
  const update: RequestHandler = async (req, res) => {
    const { id } = req.params as TopicIdParams;
    res.status(200).json(await service.update(id, req.body as UpdateTopicBody, actorContext(req)));
  };
  const remove: RequestHandler = async (req, res) => {
    const { id } = req.params as TopicIdParams;
    res.status(200).json(await service.remove(id, actorContext(req)));
  };

  const router = Router();
  router.get('/', list);
  router.get('/:id', validate({ params: topicIdParamsSchema }), getById);
  router.post('/', validate({ body: createTopicBodySchema }), create);
  router.patch(
    '/:id',
    validate({ params: topicIdParamsSchema, body: updateTopicBodySchema }),
    update,
  );
  router.delete('/:id', validate({ params: topicIdParamsSchema }), remove);
  return router;
}
