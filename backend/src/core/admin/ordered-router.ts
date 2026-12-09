import { Router } from 'express';
import type { Request } from 'express';
import type { z } from 'zod';
import { getAuthUser } from '../auth/guards.js';
import { validate } from '../http/validate.js';
import { reorderBodySchema, uuidIdParamsSchema } from './content-schema.js';
import type { ReorderBody } from './content-schema.js';
import type { AdminActor, OrderedRow, OrderedService } from './ordered-content.js';

export type OrderedRouterConfig<Row extends OrderedRow, Create, Patch> = {
  service: OrderedService<Row, Create, Patch>;
  createSchema?: z.ZodType<Create>;
  patchSchema: z.ZodType<Patch>;
  idParamsSchema?: z.ZodType;
  allowRemove?: boolean;
};

function actorOf(req: Request): AdminActor {
  return { actorId: getAuthUser(req).id, ip: req.ip ?? null };
}

function idOf(req: Request): string {
  const value = req.params['id'];
  return typeof value === 'string' ? value : '';
}

export function createOrderedRouter<Row extends OrderedRow, Create, Patch>({
  service,
  createSchema,
  patchSchema,
  idParamsSchema = uuidIdParamsSchema,
  allowRemove = true,
}: OrderedRouterConfig<Row, Create, Patch>): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.status(200).json({ items: await service.list() });
  });

  if (createSchema) {
    router.post('/', validate({ body: createSchema }), async (req, res) => {
      const item = await service.create(req.body as Create, actorOf(req));
      res.status(201).json({ item });
    });
  }

  router.post('/reorder', validate({ body: reorderBodySchema }), async (req, res) => {
    const body = req.body as ReorderBody;
    res.status(200).json({ items: await service.reorder(body.ids, actorOf(req)) });
  });

  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: patchSchema }),
    async (req, res) => {
      const item = await service.update(idOf(req), req.body as Patch, actorOf(req));
      res.status(200).json({ item });
    },
  );

  if (allowRemove) {
    router.delete('/:id', validate({ params: idParamsSchema }), async (req, res) => {
      const id = idOf(req);
      await service.remove(id, actorOf(req));
      res.status(200).json({ id });
    });
  }

  return router;
}
