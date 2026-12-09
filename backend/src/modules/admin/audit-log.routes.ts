import { Router } from 'express';
import type { RootDatabase } from '../../core/db/tx.js';
import { validate } from '../../core/http/validate.js';
import { createAuditLogRepository } from './audit-log.repository.js';
import { auditLogQuerySchema } from './audit-log.schema.js';
import { createAuditLogService } from './audit-log.service.js';

export function createAuditLogRouter({ db }: { db: RootDatabase }): Router {
  const service = createAuditLogService(createAuditLogRepository(db));
  const router = Router();
  router.get('/', validate({ query: auditLogQuerySchema }), async (req, res) => {
    const result = await service.list(req.query);
    res.status(200).json(result);
  });
  return router;
}
