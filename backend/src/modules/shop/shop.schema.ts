import { z } from 'zod';
import { i18nTextSchema } from '../../core/db/types.js';

export const shopQuerySchema = z.object({});

export const shopItemSchema = z.object({
  id: z.string().min(1),
  category: z.string().min(1),
  title: i18nTextSchema,
  description: i18nTextSchema,
  priceUzs: z.number().int().nonnegative(),
  position: z.number().int().nonnegative(),
});

export type ShopItemDto = z.infer<typeof shopItemSchema>;

export const shopResponseSchema = z.object({
  items: z.array(shopItemSchema),
});

export type ShopResponse = z.infer<typeof shopResponseSchema>;
