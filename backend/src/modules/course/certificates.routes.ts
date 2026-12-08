import { Router } from 'express';
import type { RequestHandler } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import type { AuthGuards } from '../../core/auth/guards.js';
import { getAuthUser } from '../../core/auth/guards.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CERTIFICATE_VERIFY_RATE_LIMIT,
  RATE_LIMIT_WINDOW_MS,
} from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import { createCertificatesService } from './certificates.service.js';
import { certificateCodeParamsSchema } from './course.schema.js';
import type { CertificateCodeParams } from './course.schema.js';

export type CertificatesRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
};

export type MyCertificatesRouterDeps = {
  db: RootDatabase;
  guards: AuthGuards;
};

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createCertificatesRouter({ db, redis, logger }: CertificatesRouterDeps): Router {
  const service = createCertificatesService({ db });

  const verifyLimiter = createRateLimit({
    name: 'certificate-verify',
    limit: CERTIFICATE_VERIFY_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    redis,
    logger,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? '0.0.0.0'),
  });

  const router = Router();
  router.get(
    '/:code',
    verifyLimiter,
    noStore,
    validate({ params: certificateCodeParamsSchema }),
    async (req, res) => {
      const { code } = req.params as CertificateCodeParams;
      const result = await service.verifyByCode(code);
      res.status(200).json(result);
    },
  );

  return router;
}

export function createMyCertificatesRouter({ db, guards }: MyCertificatesRouterDeps): Router {
  const service = createCertificatesService({ db });

  const router = Router();
  router.use(noStore);
  router.use(guards.requireAuth);

  router.get('/', async (req, res) => {
    const user = getAuthUser(req);
    const result = await service.listMine(user.id);
    res.status(200).json(result);
  });

  return router;
}
