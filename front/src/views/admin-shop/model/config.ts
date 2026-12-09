import { z } from 'zod';
import {
  CONTENT_LONG_TEXT_MAX,
  CONTENT_SHORT_TEXT_MAX,
  SHOP_PRICE_MAX_UZS,
  type OrderedListConfig,
} from '@/features/admin-edit-content';
import { SHOP_CATEGORIES } from '@/entities/shop-item';
import { I18nTextSchema, formatThinSpace, pickI18nText } from '@/shared/lib';

const ShopItemSchema = z.object({
  id: z.string().min(1),
  category: z.string(),
  title: I18nTextSchema,
  description: I18nTextSchema,
  priceUzs: z.number().int().nonnegative(),
  isActive: z.boolean(),
});

type AdminShopItem = z.infer<typeof ShopItemSchema>;

const CATEGORY_LABEL_KEYS: Record<string, string> = {
  'Test bazasi': 'categories.testBazasi',
  Kitob: 'categories.kitob',
  Hujjat: 'categories.hujjat',
  Xizmat: 'categories.xizmat',
  Audio: 'categories.audio',
};

export const SHOP_CONFIG: OrderedListConfig<AdminShopItem> = {
  section: 'shop',
  endpoint: '/admin/shop',
  itemSchema: ShopItemSchema,
  canCreate: false,
  canDelete: false,
  fields: [
    {
      name: 'category',
      kind: 'select',
      options: SHOP_CATEGORIES.map((value) => ({
        value,
        labelKey: CATEGORY_LABEL_KEYS[value] ?? value,
      })),
    },
    { name: 'title', kind: 'i18n', maxLength: CONTENT_SHORT_TEXT_MAX },
    { name: 'description', kind: 'i18nArea', maxLength: CONTENT_LONG_TEXT_MAX },
    { name: 'priceUzs', kind: 'number', min: 0, max: SHOP_PRICE_MAX_UZS },
    { name: 'isActive', kind: 'checkbox' },
  ],
  columns: [
    {
      id: 'title',
      render: (item, { locale }) => pickI18nText(item.title, locale),
      className: 'max-w-80 truncate',
    },
    {
      id: 'category',
      render: (item, { t }) => {
        const key = CATEGORY_LABEL_KEYS[item.category];
        return key ? t(key) : item.category;
      },
      className: 'whitespace-nowrap',
    },
    {
      id: 'price',
      render: (item, { t }) => t('priceValue', { price: formatThinSpace(item.priceUzs) }),
      className: 'whitespace-nowrap tabular-nums',
    },
    {
      id: 'status',
      render: (item, { t }) => (item.isActive ? t('statusActive') : t('statusHidden')),
      className: 'whitespace-nowrap',
    },
  ],
  getLabel: (item, locale) => pickI18nText(item.title, locale),
};
