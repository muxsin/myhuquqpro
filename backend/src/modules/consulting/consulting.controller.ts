import type { RequestHandler } from 'express';
import type { ListConsultingQuery } from './consulting.schema.js';
import type { ConsultingService } from './consulting.service.js';

export type ConsultingController = {
  listCases: RequestHandler;
  listLaws: RequestHandler;
};

export function createConsultingController(service: ConsultingService): ConsultingController {
  return {
    listCases: async (req, res) => {
      const query = req.query as unknown as ListConsultingQuery;
      const result = await service.listCases(query);
      res.status(200).json(result);
    },

    listLaws: async (req, res) => {
      const query = req.query as unknown as ListConsultingQuery;
      const result = await service.listLaws(query);
      res.status(200).json(result);
    },
  };
}
