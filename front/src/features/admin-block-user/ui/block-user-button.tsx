'use client';

import { useTranslations } from 'next-intl';
import type { AdminUser } from '@/entities/admin-user';
import { Button, ConfirmDialog } from '@/shared/ui';
import { useBlockUser } from '../model/use-block-user';

export type BlockUserButtonProps = {
  user: AdminUser;
  currentUserId: string | undefined;
};

export function BlockUserButton({ user, currentUserId }: BlockUserButtonProps) {
  const t = useTranslations('admin.users.block');
  const { blocking, isPending, confirm } = useBlockUser(user);

  if (user.isOwner || user.id === currentUserId) {
    return null;
  }

  return (
    <ConfirmDialog
      variant={blocking ? 'destructive' : 'default'}
      loading={isPending}
      title={
        blocking ? t('blockTitle', { name: user.name }) : t('unblockTitle', { name: user.name })
      }
      description={blocking ? t('blockDescription') : t('unblockDescription')}
      confirmLabel={blocking ? t('block') : t('unblock')}
      cancelLabel={t('cancel')}
      onConfirm={confirm}
      trigger={
        <Button variant="outline" size="sm">
          {blocking ? t('block') : t('unblock')}
        </Button>
      }
    />
  );
}
