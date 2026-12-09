import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type {
  AdminCreateProCodeBody,
  AdminIdParams,
  AdminListProCodesQuery,
} from './pro.admin.schema.js';
import type { AdminActor, ProAdminService } from './pro.admin.service.js';

export type ProAdminController = {
  createCode: RequestHandler;
  listCodes: RequestHandler;
  revokeCode: RequestHandler;
};

export function adminActor(req: Request): AdminActor {
  return { actorId: getAuthUser(req).id, ip: req.ip ?? null };
}

export function createProAdminController(service: ProAdminService): ProAdminController {
  return {
    createCode: async (req, res) => {
      const result = await service.createCode(req.body as AdminCreateProCodeBody, adminActor(req));
      res.status(201).json(result);
    },

    listCodes: async (req, res) => {
      const result = await service.listCodes(req.query as unknown as AdminListProCodesQuery);
      res.status(200).json(result);
    },

    revokeCode: async (req, res) => {
      const { id } = req.params as unknown as AdminIdParams;
      const result = await service.revokeCode(id, adminActor(req));
      res.status(200).json(result);
    },
  };
}
