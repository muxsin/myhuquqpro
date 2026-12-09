'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { adminTopicKeys } from '@/entities/admin-topic';
import { useAdminQuestionMutations, type AdminQuestion } from '@/entities/admin-question';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import {
  buildQuestionInput,
  emptyQuestionDraft,
  questionToDraft,
  type QuestionDraft,
  type QuestionFormErrors,
} from './question-form';

type Params = {
  question: AdminQuestion | null;
  defaultTopicId: string;
  onDone: () => void;
};

export function useQuestionForm({ question, defaultTopicId, onDone }: Params) {
  const t = useTranslations('admin.questions.form');
  const queryClient = useQueryClient();
  const { create, update } = useAdminQuestionMutations();
  const [draft, setDraft] = useState<QuestionDraft>(() =>
    question ? questionToDraft(question) : emptyQuestionDraft(defaultTopicId),
  );
  const [errors, setErrors] = useState<QuestionFormErrors>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const isPending = create.isPending || update.isPending;

  const patch = (changes: Partial<QuestionDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setErrors({});
    setFormError(undefined);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const result = buildQuestionInput(draft, question === null);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    try {
      if (question) {
        await update.mutateAsync({ id: question.id, input: result.value });
      } else {
        await create.mutateAsync(result.value);
      }
      await queryClient.invalidateQueries({ queryKey: adminTopicKeys.all });
      toast.success(t('saved'));
      onDone();
    } catch (error) {
      const kind = getApiErrorKind(error);
      if (kind === 'conflict') setFormError(t('errors.conflict'));
      else if (kind === 'validation') setFormError(t('errors.validation'));
      else if (kind === 'forbidden') setFormError(t('errors.forbidden'));
      else if (kind === 'network') setFormError(t('errors.network'));
      else setFormError(t('errors.generic'));
    }
  };

  return { draft, errors, formError, isPending, patch, submit };
}
