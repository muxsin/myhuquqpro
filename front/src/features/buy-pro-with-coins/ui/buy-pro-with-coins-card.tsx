'use client';

import { useTranslations } from 'next-intl';
import { CoinBalance } from '@/entities/user';
import { PRO_COIN_DAYS, PRO_COIN_PRICE } from '@/shared/config';
import { cn, formatThinSpace } from '@/shared/lib';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
} from '@/shared/ui';
import type { BuyProWithCoinsResponse } from '../api/buy-pro-api';
import { useBuyProWithCoins } from '../model/use-buy-pro-with-coins';

export type BuyProWithCoinsCardProps = Readonly<{
  coins: number;
  onPurchased?: ((result: BuyProWithCoinsResponse) => void) | undefined;
  className?: string | undefined;
}>;

export function BuyProWithCoinsCard({ coins, onPurchased, className }: BuyProWithCoinsCardProps) {
  const t = useTranslations('pro');
  const { buy, resetAttempt, isPending } = useBuyProWithCoins({ onPurchased });

  const canAfford = coins >= PRO_COIN_PRICE;
  const formattedPrice = formatThinSpace(PRO_COIN_PRICE);
  const formattedCoins = formatThinSpace(coins);
  const disabledReason = t('coinBuyDisabledReason', {
    price: formattedPrice,
    coins: formattedCoins,
  });

  return (
    <Card className={cn('flex flex-col justify-between', className)}>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{t('coinBuyTitle')}</CardTitle>
          <CoinBalance
            coins={coins}
            variant="soft"
            label={t('currentBalance', { coins: formattedCoins })}
          />
        </div>
        <CardDescription>
          {t('coinBuyDescription', { price: formattedPrice, days: PRO_COIN_DAYS })}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {canAfford ? (
          <ConfirmDialog
            variant="default"
            title={t('coinBuyConfirmTitle', {
              price: formattedPrice,
              days: PRO_COIN_DAYS,
            })}
            description={t('coinBuyConfirmDescription', {
              price: formattedPrice,
              days: PRO_COIN_DAYS,
            })}
            confirmLabel={t('coinBuyConfirmAction')}
            cancelLabel={t('coinBuyCancelAction')}
            loading={isPending}
            onOpenChange={(open) => {
              if (!open) {
                resetAttempt();
              }
            }}
            onConfirm={async () => {
              await buy();
            }}
            trigger={
              <Button type="button" variant="default" className="w-full sm:w-auto">
                {t('coinBuyButton', { price: formattedPrice })}
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            <Button
              type="button"
              variant="default"
              disabled
              disabledReason={disabledReason}
              className="w-full sm:w-auto"
            >
              {t('coinBuyButton', { price: formattedPrice })}
            </Button>
            <p className="text-label-s text-muted-foreground">{disabledReason}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
