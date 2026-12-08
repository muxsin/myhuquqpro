import { asc, eq } from 'drizzle-orm';
import { shopItems } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type ShopItemRow = {
  id: string;
  category: string;
  title: I18nText;
  description: I18nText;
  priceUzs: number;
  position: number;
};

export async function findActiveShopItems(executor: Executor): Promise<ShopItemRow[]> {
  return executor
    .select({
      id: shopItems.id,
      category: shopItems.category,
      title: shopItems.title,
      description: shopItems.description,
      priceUzs: shopItems.priceUzs,
      position: shopItems.position,
    })
    .from(shopItems)
    .where(eq(shopItems.isActive, true))
    .orderBy(asc(shopItems.position), asc(shopItems.id));
}
