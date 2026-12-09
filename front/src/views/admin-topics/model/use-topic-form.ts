'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useAdminTopicMutations, type AdminTopic } from '@/entities/admin-topic';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import {
  buildTopicInput,
  emptyTopicDraft,
  topicToDraft,
  type TopicDraft,
  type TopicFormErrors,
} from './topic-form';

type Params = {
  topic: AdminTopic | null;
  nextSort: number;
  onDone: () => void;
};

export function useTopicForm({ topic, nextSort, onDone }: Params) {
  const t = useTranslations('admin.topics.form');
  const { create, update } = useAdminTopicMutations();
  const [draft, setDraft] = useState<TopicDraft>(() =>
    topic ? topicToDraft(topic) : emptyTopicDraft(nextSort),
  );
  const [errors, setErrors] = useState<TopicFormErrors>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const isPending = create.isPending || update.isPending;

  const setField = <K extends keyof TopicDraft>(key: K, value: TopicDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormError(undefined);
  };

  const handleError = (error: unknown) => {
    const kind = getApiErrorKind(error);
    if (kind === 'conflict') setFormError(t('errors.conflict'));
    else if (kind === 'validation') setFormError(t('errors.validation'));
    else if (kind === 'forbidden') setFormError(t('errors.forbidden'));
    else if (kind === 'network') setFormError(t('errors.network'));
    else setFormError(t('errors.generic'));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const result = buildTopicInput(draft, topic === null);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    try {
      if (topic) {
        const { sort, icon, name, description } = result.value;
        await update.mutateAsync({ id: topic.id, input: { sort, icon, name, description } });
      } else {
        await create.mutateAsync(result.value);
      }
      toast.success(t('saved'));
      onDone();
    } catch (error) {
      handleError(error);
    }
  };

  return { draft, errors, formError, isPending, setField, submit };
}
