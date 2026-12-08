import { z } from 'zod';
import { I18nTextSchema } from '@/shared/lib';

export const SHOP_CATEGORIES = ['Test bazasi', 'Kitob', 'Hujjat', 'Xizmat', 'Audio'] as const;

export const ShopCategorySchema = z.enum(SHOP_CATEGORIES);
export type ShopCategory = z.infer<typeof ShopCategorySchema>;

export const ShopItemSchema = z.object({
  id: z.string().min(1),
  category: ShopCategorySchema,
  title: I18nTextSchema,
  description: I18nTextSchema,
  priceUzs: z.number().int().nonnegative(),
  position: z.number().int().nonnegative(),
});

export type ShopItem = z.infer<typeof ShopItemSchema>;

export const ShopResponseSchema = z.object({
  items: z.array(ShopItemSchema),
});

export type ShopResponse = z.infer<typeof ShopResponseSchema>;
