import type { RequestHandler } from 'express';
import type { ShopService } from './shop.service.js';

export type ShopController = {
  listItems: RequestHandler;
};

export function createShopController(service: ShopService): ShopController {
  return {
    listItems: async (_req, res) => {
      const result = await service.listItems();
      res.status(200).json(result);
    },
  };
}
