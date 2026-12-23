import type { ShopCategory, ShopItem } from '@/entities/shop-item';

const MATERIAL_CATEGORIES: readonly ShopCategory[] = ['Test bazasi', 'Kitob'];

export function pickMaterials(items: readonly ShopItem[], limit: number): ShopItem[] {
  return items
    .filter((item) => MATERIAL_CATEGORIES.includes(item.category))
    .sort((left, right) => left.position - right.position)
    .slice(0, limit);
}
