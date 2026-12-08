import type { RequestHandler } from 'express';
import type { ListLegalEnglishQuery } from './legal-english.schema.js';
import type { LegalEnglishService } from './legal-english.service.js';

export type LegalEnglishController = {
  listAll: RequestHandler;
};

export function createLegalEnglishController(service: LegalEnglishService): LegalEnglishController {
  return {
    listAll: async (req, res) => {
      const query = req.query as unknown as ListLegalEnglishQuery;
      const result = await service.listAll(query);
      res.status(200).json(result);
    },
  };
}
