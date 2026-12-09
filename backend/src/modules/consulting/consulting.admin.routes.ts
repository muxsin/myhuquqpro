import { createOrderedService } from '../../core/admin/ordered-content.js';
import { createOrderedRouter } from '../../core/admin/ordered-router.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import type { AdminDomainRouter } from '../admin/admin.router.js';
import { adminCasesRepository, adminLawsRepository } from './consulting.admin.repository.js';
import {
  createCaseBodySchema,
  createLawBodySchema,
  updateCaseBodySchema,
  updateLawBodySchema,
} from './consulting.admin.schema.js';
import { invalidateConsultingCache, invalidateLawsCache } from './consulting.service.js';

export type AdminConsultingRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

export function createAdminConsultingRouters({
  db,
  redis,
  logger,
  revalidator,
}: AdminConsultingRouterDeps): AdminDomainRouter[] {
  const cases = createOrderedService({
    db,
    logger,
    revalidator,
    entity: 'consulting_case',
    revalidateEntity: 'case',
    repository: adminCasesRepository,
    afterCommit: () => invalidateConsultingCache({ redis, logger }),
  });
  const laws = createOrderedService({
    db,
    logger,
    revalidator,
    entity: 'law',
    revalidateEntity: 'laws',
    repository: adminLawsRepository,
    afterCommit: () => invalidateLawsCache({ redis, logger }),
  });

  return [
    {
      path: '/consulting',
      router: createOrderedRouter({
        service: cases,
        createSchema: createCaseBodySchema,
        patchSchema: updateCaseBodySchema,
      }),
    },
    {
      path: '/laws',
      router: createOrderedRouter({
        service: laws,
        createSchema: createLawBodySchema,
        patchSchema: updateLawBodySchema,
      }),
    },
  ];
}
