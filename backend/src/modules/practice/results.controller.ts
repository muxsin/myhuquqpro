import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { ResultsQuery } from './results.schema.js';
import type { ResultsService } from './results.service.js';

export type ResultsController = {
  list: RequestHandler;
};

export function createResultsController(service: ResultsService): ResultsController {
  return {
    list: async (req, res) => {
      const user = getAuthUser(req);
      const { cursor } = req.query as ResultsQuery;
      const result = await service.list(user.id, cursor);
      res.status(200).json(result);
    },
  };
}
