'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { adminTopicKeys } from '@/entities/admin-topic';
import { useAdminLectureMutations, type AdminLecture } from '@/entities/admin-lecture';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import {
  buildLectureInput,
  emptyLectureDraft,
  lectureToDraft,
  type LectureDraft,
  type LectureFormErrors,
} from './lecture-form';

type Params = {
  topicId: string;
  lecture: AdminLecture | null;
  onDone: () => void;
};

export function useLectureForm({ topicId, lecture, onDone }: Params) {
  const t = useTranslations('admin.lectures.form');
  const queryClient = useQueryClient();
  const { create, update } = useAdminLectureMutations();
  const [draft, setDraft] = useState<LectureDraft>(() =>
    lecture ? lectureToDraft(lecture) : emptyLectureDraft(),
  );
  const [errors, setErrors] = useState<LectureFormErrors>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const isPending = create.isPending || update.isPending;

  const setField = <K extends keyof LectureDraft>(key: K, value: LectureDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormError(undefined);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const result = buildLectureInput(draft);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    try {
      if (lecture) await update.mutateAsync({ id: lecture.id, input: result.value });
      else await create.mutateAsync({ topicId, ...result.value });
      await queryClient.invalidateQueries({ queryKey: adminTopicKeys.all });
      toast.success(t('saved'));
      onDone();
    } catch (error) {
      const kind = getApiErrorKind(error);
      if (kind === 'validation') setFormError(t('errors.validation'));
      else if (kind === 'forbidden') setFormError(t('errors.forbidden'));
      else if (kind === 'network') setFormError(t('errors.network'));
      else setFormError(t('errors.generic'));
    }
  };

  return { draft, errors, formError, isPending, setField, submit };
}
