import { Router } from 'express';
import type { Request } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import type { AdminDomainRouter } from '../admin/admin.router.js';
import { landingParamsSchema, updateLandingBodySchema } from './landing.schema.js';
import type { UpdateLandingInput } from './landing.schema.js';
import { createSiteAdminService } from './site.admin.service.js';
import type { SiteActor } from './site.admin.service.js';
import { updateTickerBodySchema } from './ticker.schema.js';
import type { UpdateTickerInput } from './ticker.schema.js';

export type AdminSiteRouterDeps = {
  db: RootDatabase;
  redis?: RedisHandle | null | undefined;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

function actorOf(req: Request): SiteActor {
  return { actorId: getAuthUser(req).id, ip: req.ip ?? null };
}

export function createAdminSiteRouters(deps: AdminSiteRouterDeps): AdminDomainRouter[] {
  const service = createSiteAdminService(deps);

  const landing = Router();
  landing.get('/', async (_req, res) => {
    const rows = await service.listLanding();
    res.status(200).json({ items: rows });
  });
  landing.patch(
    '/:slug',
    validate({ params: landingParamsSchema, body: updateLandingBodySchema }),
    async (req, res) => {
      const slug = typeof req.params['slug'] === 'string' ? req.params['slug'] : '';
      const item = await service.updateLanding(slug, req.body as UpdateLandingInput, actorOf(req));
      res.status(200).json({ item });
    },
  );

  const ticker = Router();
  ticker.get('/', async (_req, res) => {
    res.status(200).json(await service.getTicker());
  });
  ticker.put('/', validate({ body: updateTickerBodySchema }), async (req, res) => {
    const body = req.body as UpdateTickerInput;
    res.status(200).json(await service.putTicker(body.lines, actorOf(req)));
  });
  ticker.post('/reset', async (req, res) => {
    res.status(200).json(await service.resetTicker(actorOf(req)));
  });

  return [
    { path: '/landing-pages', router: landing },
    { path: '/ticker', router: ticker },
  ];
}
