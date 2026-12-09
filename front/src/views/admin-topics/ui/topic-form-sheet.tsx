'use client';

import { useTranslations } from 'next-intl';
import type { AdminTopic } from '@/entities/admin-topic';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui';
import { TopicFormBody } from './topic-form-body';

export type TopicFormTarget = { kind: 'create' } | { kind: 'edit'; topic: AdminTopic };

type TopicFormSheetProps = {
  target: TopicFormTarget | null;
  nextSort: number;
  onClose: () => void;
};

export function TopicFormSheet({ target, nextSort, onClose }: TopicFormSheetProps) {
  const t = useTranslations('admin.topics.form');
  const topic = target?.kind === 'edit' ? target.topic : null;

  return (
    <Sheet open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent size="wide" closeLabel={t('close')}>
        <SheetHeader>
          <SheetTitle>{topic ? t('editTitle') : t('createTitle')}</SheetTitle>
          <SheetDescription>{t('intro')}</SheetDescription>
        </SheetHeader>
        {target ? (
          <TopicFormBody
            key={topic?.id ?? 'new'}
            topic={topic}
            nextSort={nextSort}
            onDone={onClose}
            onCancel={onClose}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
