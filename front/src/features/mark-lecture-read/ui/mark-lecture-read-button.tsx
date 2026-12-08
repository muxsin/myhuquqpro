'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/ui';
import { useMarkLectureRead } from '../model/use-mark-lecture-read';

export type MarkLectureReadButtonProps = Readonly<{
  topicId: string;
  isRead: boolean;
  onMarked?: (() => void) | undefined;
  className?: string | undefined;
}>;

export function MarkLectureReadButton({
  topicId,
  isRead,
  onMarked,
  className,
}: MarkLectureReadButtonProps) {
  const t = useTranslations('course');
  const { markRead, isPending } = useMarkLectureRead({ topicId, onMarked });

  if (isRead) {
    return (
      <Button
        type="button"
        variant="soft"
        disabled
        disabledReason={t('alreadyRead')}
        className={className}
      >
        <Check className="size-4" aria-hidden="true" />
        <span>{t('readDone')}</span>
      </Button>
    );
  }

  return (
    <Button type="button" loading={isPending} onClick={markRead} className={className}>
      {t('markReadButton')}
    </Button>
  );
}
