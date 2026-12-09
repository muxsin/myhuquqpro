import type { Router } from 'express';
import { createOrderedService } from '../../core/admin/ordered-content.js';
import { createOrderedRouter } from '../../core/admin/ordered-router.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { adminCheatsheetRepository } from './cheatsheets.admin.repository.js';
import {
  createCheatsheetBodySchema,
  updateCheatsheetBodySchema,
} from './cheatsheets.admin.schema.js';
import { invalidateCheatsheetCache } from './cheatsheets.service.js';

export type AdminCheatsheetRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

export function createAdminCheatsheetRouter({
  db,
  redis,
  logger,
  revalidator,
}: AdminCheatsheetRouterDeps): Router {
  const service = createOrderedService({
    db,
    logger,
    revalidator,
    entity: 'cheatsheet',
    revalidateEntity: 'cheatsheet',
    repository: adminCheatsheetRepository,
    afterCommit: () => invalidateCheatsheetCache({ redis, logger }),
  });

  return createOrderedRouter({
    service,
    createSchema: createCheatsheetBodySchema,
    patchSchema: updateCheatsheetBodySchema,
  });
}
