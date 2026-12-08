import type { ShopCategory, ShopItem } from './schemas';

export const SHOP_FILTER_SLUGS = ['all', 'test-bazasi', 'kitob', 'hujjat'] as const;
export type ShopFilterSlug = (typeof SHOP_FILTER_SLUGS)[number];

export type ShopFilterChip = Readonly<{
  slug: ShopFilterSlug;
  labelKey: 'chips.all' | 'chips.testBazasi' | 'chips.kitob' | 'chips.hujjat';
}>;

export const SHOP_FILTER_CHIPS: readonly ShopFilterChip[] = [
  { slug: 'all', labelKey: 'chips.all' },
  { slug: 'test-bazasi', labelKey: 'chips.testBazasi' },
  { slug: 'kitob', labelKey: 'chips.kitob' },
  { slug: 'hujjat', labelKey: 'chips.hujjat' },
];

const CATEGORY_BY_FILTER: Readonly<Record<Exclude<ShopFilterSlug, 'all'>, ShopCategory>> = {
  'test-bazasi': 'Test bazasi',
  kitob: 'Kitob',
  hujjat: 'Hujjat',
};

export type ShopCategoryLabelKey =
  | 'categories.testBazasi'
  | 'categories.kitob'
  | 'categories.hujjat'
  | 'categories.xizmat'
  | 'categories.audio';

const CATEGORY_LABEL_KEY_MAP: Readonly<Record<ShopCategory, ShopCategoryLabelKey>> = {
  'Test bazasi': 'categories.testBazasi',
  Kitob: 'categories.kitob',
  Hujjat: 'categories.hujjat',
  Xizmat: 'categories.xizmat',
  Audio: 'categories.audio',
};

export function normalizeShopFilter(rawSlug: string | string[] | undefined): ShopFilterSlug {
  const value = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug;
  if (!value) {
    return 'all';
  }
  const normalized = value.trim().toLowerCase();
  if ((SHOP_FILTER_SLUGS as readonly string[]).includes(normalized)) {
    return normalized as ShopFilterSlug;
  }
  return 'all';
}

export function filterShopItems(items: readonly ShopItem[], filter: ShopFilterSlug): ShopItem[] {
  if (filter === 'all') {
    return [...items];
  }
  const targetCategory = CATEGORY_BY_FILTER[filter];
  return items.filter((item) => item.category === targetCategory);
}

export function getShopCategoryLabelKey(category: ShopCategory): ShopCategoryLabelKey {
  return CATEGORY_LABEL_KEY_MAP[category];
}
