import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { UpdateMeBody } from './users.schema.js';
import type { UsersService } from './users.service.js';

export type UsersController = {
  getMe: RequestHandler;
  updateMe: RequestHandler;
};

export function createUsersController(service: UsersService): UsersController {
  return {
    getMe: async (req, res) => {
      const user = getAuthUser(req);
      res.status(200).json(await service.getMe(user));
    },

    updateMe: async (req, res) => {
      const user = getAuthUser(req);
      const updated = await service.updateMe(user, req.body as UpdateMeBody);
      res.status(200).json(updated);
    },
  };
}
