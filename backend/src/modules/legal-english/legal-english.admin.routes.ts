import { createOrderedService } from '../../core/admin/ordered-content.js';
import { createOrderedRouter } from '../../core/admin/ordered-router.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import type { AdminDomainRouter } from '../admin/admin.router.js';
import {
  adminCollocationsRepository,
  adminTermsRepository,
} from './legal-english.admin.repository.js';
import {
  createCollocationBodySchema,
  createTermBodySchema,
  termIdParamsSchema,
  updateCollocationBodySchema,
  updateTermBodySchema,
} from './legal-english.admin.schema.js';
import { syncLegalEnglishQuestions } from './legal-english.questions.js';
import { invalidateLegalEnglishCache } from './legal-english.service.js';

export type AdminLegalEnglishRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

const INSUFFICIENT_TERMS_PREFIX = 'Insufficient distinct legal terms';

export function createAdminLegalEnglishRouters({
  db,
  redis,
  logger,
  revalidator,
}: AdminLegalEnglishRouterDeps): AdminDomainRouter[] {
  const afterCommit = () => invalidateLegalEnglishCache({ redis, logger });

  const terms = createOrderedService({
    db,
    logger,
    revalidator,
    entity: 'legal_term',
    revalidateEntity: 'legalTerm',
    repository: adminTermsRepository,
    afterWrite: async (tx) => {
      try {
        await syncLegalEnglishQuestions(tx);
      } catch (error) {
        if (error instanceof Error && error.message.startsWith(INSUFFICIENT_TERMS_PREFIX)) {
          throw new AppError(
            'CONFLICT',
            'Not enough distinct terms to build legal English questions',
          );
        }
        throw error;
      }
    },
    afterCommit,
  });
  const collocations = createOrderedService({
    db,
    logger,
    revalidator,
    entity: 'collocation',
    revalidateEntity: 'collocation',
    repository: adminCollocationsRepository,
    afterCommit,
  });

  return [
    {
      path: '/legal-english/terms',
      router: createOrderedRouter({
        service: terms,
        createSchema: createTermBodySchema,
        patchSchema: updateTermBodySchema,
        idParamsSchema: termIdParamsSchema,
      }),
    },
    {
      path: '/legal-english/collocations',
      router: createOrderedRouter({
        service: collocations,
        createSchema: createCollocationBodySchema,
        patchSchema: updateCollocationBodySchema,
      }),
    },
  ];
}
