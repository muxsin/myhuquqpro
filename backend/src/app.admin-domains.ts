import express from 'express';
import type { RequestHandler } from 'express';
import type { RedisHandle } from './core/cache/redis.js';
import { API_PREFIX, JSON_BODY_LIMIT } from './core/config/constants.js';
import type { DbHandle } from './core/db/client.js';
import type { Logger } from './core/logger/logger.js';
import type { Revalidator } from './core/revalidate/revalidate.js';
import type { AdminDomainRouter } from './modules/admin/admin.router.js';
import { createAdminArticlesRouter } from './modules/articles/articles.admin.routes.js';
import { createAdminCheatsheetRouter } from './modules/cheatsheets/cheatsheets.admin.routes.js';
import { createAdminConsultingRouters } from './modules/consulting/consulting.admin.routes.js';
import { createAdminLecturesRouter } from './modules/lectures/lectures.admin.routes.js';
import { createAdminLegalEnglishRouters } from './modules/legal-english/legal-english.admin.routes.js';
import { createAdminVideosRouter } from './modules/media/media.admin.routes.js';
import { createAdminProCodesRouter } from './modules/pro/pro.admin.routes.js';
import { createAdminQuestionsRouter } from './modules/questions/questions.admin.routes.js';
import { createAdminShopRouter } from './modules/shop/shop.admin.routes.js';
import { createAdminSiteRouters } from './modules/site/site.admin.routes.js';
import { createAdminTopicsRouter } from './modules/topics/topics.admin.routes.js';
import { createAdminUsersRouter } from './modules/users/users.admin.routes.js';
import type { OnUserBlocked } from './modules/users/users.admin.service.js';

export type AdminDomainsDeps = {
  db: DbHandle['db'];
  redis: RedisHandle | null;
  logger: Logger;
  revalidator: Revalidator;
  now: (() => Date) | undefined;
  onUserBlocked: OnUserBlocked | undefined;
};

const ROUTE_PARSED_BODY_PREFIXES = [
  `${API_PREFIX}/admin/articles`,
  `${API_PREFIX}/admin/questions/import`,
].map((prefix) => prefix.toLowerCase());

export function hasRouteParsedBody(path: string): boolean {
  const lower = path.toLowerCase();
  return ROUTE_PARSED_BODY_PREFIXES.some(
    (prefix) => lower === prefix || lower.startsWith(`${prefix}/`),
  );
}

export function createGlobalJsonParser(): RequestHandler {
  const parse: RequestHandler = express.json({ limit: JSON_BODY_LIMIT });
  return (req, res, next) => {
    if (hasRouteParsedBody(req.path)) {
      next();
      return;
    }
    parse(req, res, next);
  };
}

export function createAdminDomains({
  db,
  redis,
  logger,
  revalidator,
  now,
  onUserBlocked,
}: AdminDomainsDeps): AdminDomainRouter[] {
  return [
    { path: '/users', router: createAdminUsersRouter({ db, logger, now, onUserBlocked }) },
    { path: '/pro-codes', router: createAdminProCodesRouter({ db, now }) },
    {
      path: '/articles',
      router: createAdminArticlesRouter({ db, redis, logger, revalidator, now }),
    },
    { path: '/videos', router: createAdminVideosRouter({ db, redis, logger, revalidator }) },
    {
      path: '/cheatsheet',
      router: createAdminCheatsheetRouter({ db, redis, logger, revalidator }),
    },
    ...createAdminConsultingRouters({ db, redis, logger, revalidator }),
    ...createAdminLegalEnglishRouters({ db, redis, logger, revalidator }),
    { path: '/shop', router: createAdminShopRouter({ db, redis, logger, revalidator }) },
    ...createAdminSiteRouters({ db, redis, logger, revalidator }),
    {
      path: '/questions',
      router: createAdminQuestionsRouter({ db, redis, logger, revalidator, now }),
    },
    { path: '/topics', router: createAdminTopicsRouter({ db, redis, logger, revalidator }) },
    { path: '/lectures', router: createAdminLecturesRouter({ db, redis, logger, revalidator }) },
  ];
}
