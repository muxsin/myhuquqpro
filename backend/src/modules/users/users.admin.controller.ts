import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { AdminSetUserProBody } from '../pro/pro.admin.schema.js';
import type { ProAdminGrantService } from '../pro/pro.admin-grant.service.js';
import type { AdminActor } from '../pro/pro.admin.service.js';
import type { AdminListUsersQuery, AdminUserIdParams } from './users.admin.schema.js';
import type { UsersAdminService } from './users.admin.service.js';

function adminActor(req: Request): AdminActor {
  return { actorId: getAuthUser(req).id, ip: req.ip ?? null };
}

export type UsersAdminController = {
  list: RequestHandler;
  block: RequestHandler;
  unblock: RequestHandler;
  setPro: RequestHandler;
};

export function createUsersAdminController(
  service: UsersAdminService,
  proGrantService: ProAdminGrantService,
): UsersAdminController {
  return {
    list: async (req, res) => {
      const result = await service.list(req.query as unknown as AdminListUsersQuery);
      res.status(200).json(result);
    },

    block: async (req, res) => {
      const { id } = req.params as unknown as AdminUserIdParams;
      res.status(200).json(await service.block(id, adminActor(req)));
    },

    unblock: async (req, res) => {
      const { id } = req.params as unknown as AdminUserIdParams;
      res.status(200).json(await service.unblock(id, adminActor(req)));
    },

    setPro: async (req, res) => {
      const { id } = req.params as unknown as AdminUserIdParams;
      const result = await proGrantService.setUserPro(
        id,
        req.body as AdminSetUserProBody,
        adminActor(req),
      );
      res.status(200).json(result);
    },
  };
}
