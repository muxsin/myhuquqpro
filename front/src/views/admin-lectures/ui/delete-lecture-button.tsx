'use client';

import { useTranslations } from 'next-intl';
import { Button, ConfirmDialog } from '@/shared/ui';
import { useDeleteLecture } from '../model/use-delete-lecture';

type DeleteLectureButtonProps = {
  id: string;
  heading: string;
};

export function DeleteLectureButton({ id, heading }: DeleteLectureButtonProps) {
  const t = useTranslations('admin.lectures.delete');
  const { isPending, confirm } = useDeleteLecture(id);

  return (
    <ConfirmDialog
      loading={isPending}
      title={t('title', { heading })}
      description={t('description')}
      confirmLabel={t('confirm')}
      cancelLabel={t('cancel')}
      onConfirm={confirm}
      trigger={
        <Button variant="outline" size="sm" aria-label={t('openLabel', { heading })}>
          {t('open')}
        </Button>
      }
    />
  );
}
