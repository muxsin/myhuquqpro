import type { RequestHandler } from 'express';
import { getAuthUser } from '../../core/auth/guards.js';
import type { BuyProWithCoinsBody, RedeemProBody } from './pro.schema.js';
import type { ProService } from './pro.service.js';

export type ProController = {
  redeem: RequestHandler;
  buyWithCoins: RequestHandler;
};

export function createProController(service: ProService): ProController {
  return {
    redeem: async (req, res) => {
      const user = getAuthUser(req);
      const { code } = req.body as RedeemProBody;
      const result = await service.redeem(user.id, code);
      res.status(200).json(result);
    },

    buyWithCoins: async (req, res) => {
      const user = getAuthUser(req);
      const { requestId } = req.body as BuyProWithCoinsBody;
      const result = await service.buyWithCoins(user.id, requestId);
      res.status(200).json(result);
    },
  };
}
