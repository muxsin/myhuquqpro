'use client';

import { useTranslations } from 'next-intl';
import type { AdminProCode } from '@/entities/pro-code';
import { Button, ConfirmDialog } from '@/shared/ui';
import { useRevokeProCode } from '../model/use-revoke-pro-code';

export type RevokeProCodeButtonProps = {
  code: AdminProCode;
};

export function RevokeProCodeButton({ code }: RevokeProCodeButtonProps) {
  const t = useTranslations('admin.proCodes.revoke');
  const { isPending, confirm } = useRevokeProCode(code.id);

  if (code.state !== 'active') {
    return null;
  }

  return (
    <ConfirmDialog
      loading={isPending}
      title={t('title', { hint: code.codeHint })}
      description={t('description')}
      confirmLabel={t('confirm')}
      cancelLabel={t('cancel')}
      onConfirm={confirm}
      trigger={
        <Button variant="outline" size="sm">
          {t('open')}
        </Button>
      }
    />
  );
}
