import { asc, eq } from 'drizzle-orm';
import type { OrderedRepository } from '../../core/admin/ordered-content.js';
import { shopItems } from '../../core/db/schema/content.js';
import type { I18nText } from '../../core/db/types.js';
import type { CreateShopItemInput, UpdateShopItemInput } from './shop.admin.schema.js';

export type AdminShopItemRow = {
  id: string;
  category: string;
  title: I18nText;
  description: I18nText;
  priceUzs: number;
  position: number;
  isActive: boolean;
};

const columns = {
  id: shopItems.id,
  category: shopItems.category,
  title: shopItems.title,
  description: shopItems.description,
  priceUzs: shopItems.priceUzs,
  position: shopItems.position,
  isActive: shopItems.isActive,
};

export const adminShopRepository: OrderedRepository<
  AdminShopItemRow,
  CreateShopItemInput,
  UpdateShopItemInput
> = {
  list: (executor) =>
    executor.select(columns).from(shopItems).orderBy(asc(shopItems.position), asc(shopItems.id)),

  async findById(executor, id) {
    const [row] = await executor.select(columns).from(shopItems).where(eq(shopItems.id, id));
    return row;
  },

  async update(tx, id, patch) {
    const [row] = await tx
      .update(shopItems)
      .set(patch)
      .where(eq(shopItems.id, id))
      .returning(columns);
    return row;
  },

  async setPosition(tx, id, position) {
    await tx.update(shopItems).set({ position }).where(eq(shopItems.id, id));
  },
};
