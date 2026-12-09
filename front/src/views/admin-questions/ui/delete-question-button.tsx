'use client';

import { useTranslations } from 'next-intl';
import { Button, ConfirmDialog } from '@/shared/ui';
import { useDeleteQuestion } from '../model/use-delete-question';

type DeleteQuestionButtonProps = {
  id: string;
};

export function DeleteQuestionButton({ id }: DeleteQuestionButtonProps) {
  const t = useTranslations('admin.questions.delete');
  const { isPending, confirm } = useDeleteQuestion(id);

  return (
    <ConfirmDialog
      loading={isPending}
      title={t('title', { id })}
      description={t('description')}
      confirmLabel={t('confirm')}
      cancelLabel={t('cancel')}
      onConfirm={confirm}
      trigger={
        <Button variant="outline" size="sm" aria-label={t('openLabel', { id })}>
          {t('open')}
        </Button>
      }
    />
  );
}
