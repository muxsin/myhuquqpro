'use client';

import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { cn, formatThinSpace, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  type BadgeProps,
} from '@/shared/ui';
import { getShopCategoryLabelKey } from '../model/categories';
import type { ShopCategory, ShopItem } from '../model/schemas';

const CATEGORY_BADGE_VARIANTS: Readonly<Record<ShopCategory, BadgeProps['variant']>> = {
  'Test bazasi': 'info',
  Kitob: 'accent',
  Hujjat: 'neutral',
  Xizmat: 'warning',
  Audio: 'success',
};

export type ShopItemCardProps = Readonly<{
  item: ShopItem;
  onOrder?: ((item: ShopItem, trigger: HTMLButtonElement) => void) | undefined;
  className?: string | undefined;
}>;

export function ShopItemCard({ item, onOrder, className }: ShopItemCardProps) {
  const locale = useLocale();
  const t = useTranslations('shop');

  const title = pickI18nText(item.title, locale);
  const description = pickI18nText(item.description, locale);
  const priceLabel = t('price', { amount: formatThinSpace(item.priceUzs) });

  return (
    <Card className={cn('flex h-full flex-col justify-between', className)}>
      <CardHeader className="gap-3">
        <div className="flex flex-col items-start gap-2">
          <Badge variant={CATEGORY_BADGE_VARIANTS[item.category]} size="sm">
            {t(getShopCategoryLabelKey(item.category))}
          </Badge>
          <span className="text-body-l text-foreground tabular-nums">{priceLabel}</span>
        </div>
        <div className="space-y-1.5">
          <CardTitle className="leading-snug">{title}</CardTitle>
          <CardDescription className="line-clamp-3">{description}</CardDescription>
        </div>
      </CardHeader>

      <CardContent className="pt-0" />

      <CardFooter className="pt-0">
        <Button
          type="button"
          variant="soft"
          className="w-full"
          onClick={(event) => onOrder?.(item, event.currentTarget)}
        >
          <span>{t('orderButton')}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </CardFooter>
    </Card>
  );
}
