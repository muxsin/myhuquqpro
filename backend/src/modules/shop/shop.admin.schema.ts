import { z } from 'zod';
import { boundedI18n, boundedText, nonEmptyPatch } from '../../core/admin/content-schema.js';
import {
  ADMIN_ID_MAX,
  ADMIN_LONG_TEXT_MAX,
  ADMIN_SHORT_TEXT_MAX,
  SHOP_PRICE_MAX_UZS,
} from '../../core/config/admin-content.js';

export const shopItemIdParamsSchema = z
  .object({
    id: z
      .string()
      .regex(/^[A-Za-z0-9_.-]+$/)
      .max(ADMIN_ID_MAX),
  })
  .strict();

export const updateShopItemBodySchema = nonEmptyPatch(
  z
    .object({
      category: boundedText(ADMIN_SHORT_TEXT_MAX),
      title: boundedI18n(ADMIN_SHORT_TEXT_MAX),
      description: boundedI18n(ADMIN_LONG_TEXT_MAX),
      priceUzs: z.number().int().min(0).max(SHOP_PRICE_MAX_UZS),
      isActive: z.boolean(),
    })
    .partial()
    .strict(),
);
export type UpdateShopItemInput = z.output<typeof updateShopItemBodySchema>;
export type CreateShopItemInput = never;
