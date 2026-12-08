import type { RequestHandler } from 'express';
import { resolveArticleLocale } from './articles.service.js';
import type { ArticlesService } from './articles.service.js';
import type { ArticleDetailQuery, ListArticlesQuery } from './articles.schema.js';

export type ArticlesController = {
  list: RequestHandler;
  getBySlug: RequestHandler;
};

export function createArticlesController(service: ArticlesService): ArticlesController {
  return {
    list: async (req, res) => {
      const query = req.query as unknown as ListArticlesQuery;
      const locale = resolveArticleLocale(query.locale, req.headers['accept-language']);
      const result = await service.listPublished({
        category: query.category,
        page: query.page,
        size: query.size,
        locale,
      });
      res.status(200).json(result);
    },

    getBySlug: async (req, res) => {
      const query = req.query as unknown as ArticleDetailQuery;
      const slugParam = req.params['slug'];
      const slug = typeof slugParam === 'string' ? slugParam : '';
      const locale = resolveArticleLocale(query.locale, req.headers['accept-language']);
      const result = await service.getPublishedBySlug(slug, locale);
      res.status(200).json(result);
    },
  };
}
