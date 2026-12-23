'use client';

import { ExternalLink } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { ShopItem } from '@/entities/shop-item';
import { CONTACTS } from '@/shared/config';
import { formatThinSpace, pickI18nText } from '@/shared/lib';
import {
  Button,
  DetailList,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui';
import { buildOrderText, buildTelegramOrderUrl } from '../lib/order-link';

export type OrderDialogProps = Readonly<{
  item: ShopItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusTo?: HTMLElement | null | undefined;
}>;

export function OrderDialog({ item, open, onOpenChange, returnFocusTo }: OrderDialogProps) {
  const locale = useLocale();
  const t = useTranslations('shop');
  const tCommon = useTranslations('common');

  if (!item) {
    return null;
  }

  const title = pickI18nText(item.title, locale);
  const price = t('price', { amount: formatThinSpace(item.priceUzs) });
  const orderText = buildOrderText({
    title,
    price,
    greeting: t('orderDialog.orderTextPrefix'),
  });
  const telegramUrl = buildTelegramOrderUrl(orderText);

  const handleConfirm = async () => {
    window.open(telegramUrl, '_blank', 'noopener,noreferrer');

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(orderText);
        toast.success(t('orderDialog.copiedToast', { title }));
      } else {
        toast.error(t('orderDialog.copyFailedToast'));
      }
    } catch {
      toast.error(t('orderDialog.copyFailedToast'));
    }

    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={tCommon('close')}
        className="flex max-h-[90vh] flex-col overflow-y-auto"
        onCloseAutoFocus={(event) => {
          if (returnFocusTo) {
            event.preventDefault();
            returnFocusTo.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('orderDialog.title')}</DialogTitle>
          <DialogDescription>
            {t('orderDialog.instructions', {
              phone: CONTACTS.phoneDisplay,
              telegram: CONTACTS.telegramHandle,
              email: CONTACTS.email,
              card: CONTACTS.cardNumber,
              owner: CONTACTS.cardOwner,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1 rounded-control border border-border bg-secondary p-3.5">
            <p className="text-label-s text-muted-foreground">{t('orderDialog.itemLabel')}</p>
            <p className="text-body-m text-foreground">{title}</p>
            <p className="text-body2-m text-primary tabular-nums">{price}</p>
          </div>

          <DetailList
            items={[
              {
                label: t('orderDialog.phoneLabel'),
                value: (
                  <a
                    href={CONTACTS.phoneHref}
                    className="text-primary underline-offset-4 hover:underline tabular-nums"
                  >
                    {CONTACTS.phoneDisplay}
                  </a>
                ),
              },
              {
                label: t('orderDialog.telegramLabel'),
                value: (
                  <a
                    href={CONTACTS.telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {CONTACTS.telegramHandle}
                  </a>
                ),
              },
              {
                label: t('orderDialog.emailLabel'),
                value: (
                  <a
                    href={CONTACTS.emailHref}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {CONTACTS.email}
                  </a>
                ),
              },
              {
                label: t('orderDialog.cardLabel'),
                value: (
                  <span className="font-medium text-foreground tabular-nums">
                    {t('orderDialog.cardValue', {
                      card: CONTACTS.cardNumber,
                      owner: CONTACTS.cardOwner,
                    })}
                  </span>
                ),
              },
            ]}
          />
        </div>

        <DialogFooter sticky>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t('orderDialog.cancelButton')}
            </Button>
          </DialogClose>
          <Button type="button" variant="accent" onClick={() => void handleConfirm()}>
            <span>{t('orderDialog.confirmButton')}</span>
            <ExternalLink className="size-4" aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
