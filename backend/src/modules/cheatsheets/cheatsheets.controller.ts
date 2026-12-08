import type { RequestHandler } from 'express';
import type { ListCheatsheetQuery } from './cheatsheets.schema.js';
import type { CheatsheetsService } from './cheatsheets.service.js';

export type CheatsheetsController = {
  listItems: RequestHandler;
};

export function createCheatsheetsController(service: CheatsheetsService): CheatsheetsController {
  return {
    listItems: async (req, res) => {
      const query = req.query as unknown as ListCheatsheetQuery;
      const result = await service.listItems(query);
      res.status(200).json(result);
    },
  };
}
