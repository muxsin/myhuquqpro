import type { RequestHandler } from 'express';
import { resolveSearchLocale } from './search.service.js';
import type { SearchService } from './search.service.js';
import type { SearchQuery } from './search.schema.js';

export type SearchController = {
  search: RequestHandler;
};

export function createSearchController(service: SearchService): SearchController {
  return {
    search: async (req, res) => {
      const query = req.query as unknown as SearchQuery;
      const locale = resolveSearchLocale(query.locale, req.headers['accept-language']);
      const result = await service.search(query.q, locale);
      res.status(200).json(result);
    },
  };
}
