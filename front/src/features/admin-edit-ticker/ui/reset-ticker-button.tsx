'use client';

import { useTranslations } from 'next-intl';
import { Button, ConfirmDialog } from '@/shared/ui';

export type ResetTickerButtonProps = {
  disabled?: boolean | undefined;
  onConfirm: () => Promise<void>;
};

export function ResetTickerButton({ disabled = false, onConfirm }: ResetTickerButtonProps) {
  const t = useTranslations('admin.ticker.reset');

  return (
    <ConfirmDialog
      title={t('title')}
      description={t('description')}
      confirmLabel={t('confirm')}
      cancelLabel={t('cancel')}
      onConfirm={onConfirm}
      trigger={
        <Button type="button" variant="outline" disabled={disabled}>
          {t('open')}
        </Button>
      }
    />
  );
}
