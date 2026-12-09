'use client';

import { useTranslations } from 'next-intl';
import type { AdminQuestion } from '@/entities/admin-question';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  type SelectOption,
} from '@/shared/ui';
import { QuestionFormBody } from './question-form-body';

export type QuestionFormTarget = { kind: 'create' } | { kind: 'edit'; question: AdminQuestion };

export type EditQuestionSheetProps = {
  target: QuestionFormTarget | null;
  topicOptions: readonly SelectOption[];
  defaultTopicId: string;
  onClose: () => void;
};

export function EditQuestionSheet({
  target,
  topicOptions,
  defaultTopicId,
  onClose,
}: EditQuestionSheetProps) {
  const t = useTranslations('admin.questions.form');
  const question = target?.kind === 'edit' ? target.question : null;

  return (
    <Sheet open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent size="wide" closeLabel={t('close')}>
        <SheetHeader>
          <SheetTitle>{question ? t('editTitle') : t('createTitle')}</SheetTitle>
          <SheetDescription>{t('description')}</SheetDescription>
        </SheetHeader>
        {target ? (
          <QuestionFormBody
            key={question?.id ?? 'new'}
            question={question}
            topicOptions={topicOptions}
            defaultTopicId={defaultTopicId}
            onDone={onClose}
            onCancel={onClose}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
