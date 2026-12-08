import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { CreateDuelBody, DuelSlugParams, MyDuelsQuery } from './duels.schema.js';
import type { DuelsService } from './duels.service.js';

export type DuelsController = {
  create: RequestHandler;
  getBySlug: RequestHandler;
  join: RequestHandler;
  listMine: RequestHandler;
};

export function createDuelsController(service: DuelsService): DuelsController {
  return {
    create: async (req, res) => {
      const user = getAuthUser(req);
      const result = await service.createDuel(user.id, req.body as CreateDuelBody);
      res.status(201).json(result);
    },

    getBySlug: async (req, res) => {
      const user = getAuthUser(req);
      const { slug } = req.params as DuelSlugParams;
      const result = await service.getDuel(user.id, slug);
      res.status(200).json(result);
    },

    join: async (req, res) => {
      const user = getAuthUser(req);
      const { slug } = req.params as DuelSlugParams;
      const result = await service.joinDuel(user.id, slug);
      res.status(200).json(result);
    },

    listMine: async (req, res) => {
      const user = getAuthUser(req);
      const query = req.query as unknown as MyDuelsQuery;
      const result = await service.listMyDuels(user.id, query);
      res.status(200).json(result);
    },
  };
}
