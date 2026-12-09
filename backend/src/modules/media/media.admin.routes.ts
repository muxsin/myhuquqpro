import type { Router } from 'express';
import { createOrderedService } from '../../core/admin/ordered-content.js';
import { createOrderedRouter } from '../../core/admin/ordered-router.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { adminVideosRepository, topicExists } from './media.admin.repository.js';
import { createVideoBodySchema, updateVideoBodySchema } from './media.admin.schema.js';
import { invalidateVideosCache } from './media.service.js';

export type AdminVideosRouterDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

export function createAdminVideosRouter({
  db,
  redis,
  logger,
  revalidator,
}: AdminVideosRouterDeps): Router {
  const service = createOrderedService({
    db,
    logger,
    revalidator,
    entity: 'video',
    revalidateEntity: 'video',
    repository: adminVideosRepository,
    check: async (tx, input) => {
      if (input.topicId && !(await topicExists(tx, input.topicId))) {
        throw new AppError('VALIDATION_ERROR', 'Topic not found', [
          { location: 'body', path: 'topicId', message: 'Topic not found' },
        ]);
      }
    },
    afterCommit: () => invalidateVideosCache({ redis, logger }),
  });

  return createOrderedRouter({
    service,
    createSchema: createVideoBodySchema,
    patchSchema: updateVideoBodySchema,
  });
}
