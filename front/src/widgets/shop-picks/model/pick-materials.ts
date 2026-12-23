import type { ShopCategory, ShopItem } from '@/entities/shop-item';
import { MATERIAL_SHOP_CATEGORIES } from '@/shared/config';

const categories: readonly ShopCategory[] = MATERIAL_SHOP_CATEGORIES;

export function pickMaterials(items: readonly ShopItem[], limit: number): ShopItem[] {
  return items
    .filter((item) => categories.includes(item.category))
    .sort((left, right) => left.position - right.position)
    .slice(0, limit);
}
