'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { proCodeKeys, type CreatedProCode } from '@/entities/pro-code';
import { getApiErrorKind } from '@/shared/api';
import { createAdminProCode, CreateProCodeInputSchema } from '../api/create-pro-code-api';

type Draft = {
  durationDays: string;
  maxUses: string;
  expiresOn: string;
  note: string;
};

const EMPTY_DRAFT: Draft = { durationDays: '30', maxUses: '1', expiresOn: '', note: '' };

export type DraftField = keyof Draft;
export type FieldErrors = Partial<Record<DraftField, string>>;

function endOfDay(date: string): string {
  return new Date(`${date}T23:59:59.999+05:00`).toISOString();
}

export function useCreateProCode() {
  const t = useTranslations('admin.proCodes.create');
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [created, setCreated] = useState<CreatedProCode | null>(null);

  const mutation = useMutation({
    mutationFn: createAdminProCode,
    onSuccess: async (result) => {
      setCreated(result);
      await queryClient.invalidateQueries({ queryKey: proCodeKeys.all });
    },
    onError: (error) => {
      const kind = getApiErrorKind(error);
      if (kind === 'validation') setFormError(t('errors.validation'));
      else if (kind === 'forbidden') setFormError(t('errors.forbidden'));
      else if (kind === 'network') setFormError(t('errors.network'));
      else setFormError(t('errors.generic'));
    },
  });

  const setField = (field: DraftField, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(undefined);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    setFormError(undefined);

    const errors: FieldErrors = {};
    const expiresAt = draft.expiresOn ? endOfDay(draft.expiresOn) : null;
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      errors.expiresOn = t('errors.expires');
    }
    const parsed = CreateProCodeInputSchema.safeParse({
      durationDays: draft.durationDays.trim() === '' ? Number.NaN : Number(draft.durationDays),
      maxUses: draft.maxUses.trim() === '' ? Number.NaN : Number(draft.maxUses),
      expiresAt,
      note: draft.note.trim() === '' ? null : draft.note.trim(),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'durationDays') errors.durationDays = t('errors.days');
        if (key === 'maxUses') errors.maxUses = t('errors.uses');
        if (key === 'note') errors.note = t('errors.note');
      }
    }
    if (!parsed.success || Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    mutation.mutate(parsed.data);
  };

  const reset = () => {
    setDraft(EMPTY_DRAFT);
    setFieldErrors({});
    setFormError(undefined);
    setCreated(null);
    mutation.reset();
  };

  return {
    draft,
    fieldErrors,
    formError,
    created,
    isPending: mutation.isPending,
    setField,
    submit,
    reset,
  };
}
