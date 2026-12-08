import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import { resolveArticleLocale } from './articles.service.js';
import type { AdminActorContext, ArticlesService } from './articles.service.js';
import type {
  AdminListArticlesQuery,
  ArticleDetailQuery,
  ArticleIdParams,
  CreateArticleBody,
  ListArticlesQuery,
  PreviewArticleBody,
  UpdateArticleBody,
} from './articles.schema.js';

export type ArticlesController = {
  list: RequestHandler;
  getBySlug: RequestHandler;
  adminList: RequestHandler;
  adminGetById: RequestHandler;
  preview: RequestHandler;
  create: RequestHandler;
  update: RequestHandler;
  publish: RequestHandler;
  unpublish: RequestHandler;
  remove: RequestHandler;
};

function actorContext(req: Request): AdminActorContext {
  return {
    actorId: getAuthUser(req).id,
    ip: req.ip ?? null,
  };
}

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

    adminList: async (req, res) => {
      const query = req.query as unknown as AdminListArticlesQuery;
      const result = await service.adminList(query);
      res.status(200).json(result);
    },

    adminGetById: async (req, res) => {
      const { id } = req.params as ArticleIdParams;
      const result = await service.adminGetById(id);
      res.status(200).json(result);
    },

    preview: (req, res) => {
      const { markdown } = req.body as PreviewArticleBody;
      const result = service.adminPreview(markdown);
      res.status(200).json(result);
    },

    create: async (req, res) => {
      const body = req.body as CreateArticleBody;
      const result = await service.adminCreate(body, actorContext(req));
      res.status(201).json(result);
    },

    update: async (req, res) => {
      const { id } = req.params as ArticleIdParams;
      const body = req.body as UpdateArticleBody;
      const result = await service.adminUpdate(id, body, actorContext(req));
      res.status(200).json(result);
    },

    publish: async (req, res) => {
      const { id } = req.params as ArticleIdParams;
      const result = await service.adminPublish(id, actorContext(req));
      res.status(200).json(result);
    },

    unpublish: async (req, res) => {
      const { id } = req.params as ArticleIdParams;
      const result = await service.adminUnpublish(id, actorContext(req));
      res.status(200).json(result);
    },

    remove: async (req, res) => {
      const { id } = req.params as ArticleIdParams;
      const result = await service.adminDelete(id, actorContext(req));
      res.status(200).json(result);
    },
  };
}
