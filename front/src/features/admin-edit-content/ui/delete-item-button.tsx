'use client';

import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, ConfirmDialog } from '@/shared/ui';

export type DeleteItemButtonProps = {
  label: string;
  onConfirm: () => Promise<void>;
};

export function DeleteItemButton({ label, onConfirm }: DeleteItemButtonProps) {
  const t = useTranslations('admin.content.delete');

  return (
    <ConfirmDialog
      title={t('title', { name: label })}
      description={t('description')}
      confirmLabel={t('confirm')}
      cancelLabel={t('cancel')}
      onConfirm={onConfirm}
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('open', { name: label })}
        >
          <Trash2 className="size-4.5" aria-hidden="true" />
        </Button>
      }
    />
  );
}
