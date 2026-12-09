'use client';

import { useTranslations } from 'next-intl';
import type { AdminTopic } from '@/entities/admin-topic';
import { Button, ConfirmDialog } from '@/shared/ui';
import { useDeleteTopic } from '../model/use-delete-topic';

type DeleteTopicButtonProps = {
  topic: AdminTopic;
  name: string;
};

export function DeleteTopicButton({ topic, name }: DeleteTopicButtonProps) {
  const t = useTranslations('admin.topics.delete');
  const { isPending, confirm } = useDeleteTopic(topic.id);

  return (
    <ConfirmDialog
      loading={isPending}
      title={t('title', { name })}
      description={t('description')}
      confirmLabel={t('confirm')}
      cancelLabel={t('cancel')}
      onConfirm={confirm}
      trigger={
        <Button variant="outline" size="sm" aria-label={t('openLabel', { name })}>
          {t('open')}
        </Button>
      }
    />
  );
}
