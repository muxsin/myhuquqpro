'use client';

import { useTranslations } from 'next-intl';
import { useAdminLecture } from '@/entities/admin-lecture';
import {
  ErrorState,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
} from '@/shared/ui';
import { LectureFormBody } from './lecture-form-body';

export type LectureFormTarget = { kind: 'create' } | { kind: 'edit'; id: string };

type LectureFormSheetProps = {
  topicId: string;
  target: LectureFormTarget | null;
  onClose: () => void;
};

export function LectureFormSheet({ topicId, target, onClose }: LectureFormSheetProps) {
  const t = useTranslations('admin.lectures.form');
  const editId = target?.kind === 'edit' ? target.id : null;
  const lecture = useAdminLecture(editId);

  return (
    <Sheet open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent size="wide" closeLabel={t('close')}>
        <SheetHeader>
          <SheetTitle>{editId ? t('editTitle') : t('createTitle')}</SheetTitle>
          <SheetDescription>{t('description')}</SheetDescription>
        </SheetHeader>
        {target === null ? null : target.kind === 'create' ? (
          <LectureFormBody topicId={topicId} lecture={null} onDone={onClose} onCancel={onClose} />
        ) : lecture.isError ? (
          <ErrorState
            title={t('loadErrorTitle')}
            description={t('loadErrorDescription')}
            retryLabel={t('retry')}
            onRetry={() => void lecture.refetch()}
          />
        ) : lecture.data ? (
          <LectureFormBody
            key={lecture.data.id}
            topicId={topicId}
            lecture={lecture.data}
            onDone={onClose}
            onCancel={onClose}
          />
        ) : (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-10 w-40" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
