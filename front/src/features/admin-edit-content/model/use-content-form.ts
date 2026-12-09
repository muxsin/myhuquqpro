'use client';

import { useState, type FormEvent } from 'react';
import { ApiError } from '@/shared/api';
import {
  buildPayload,
  draftFromSource,
  emptyDraft,
  serverFieldErrors,
  type Draft,
  type DraftErrors,
} from './draft';
import type { ContentField } from './types';
import { useContentErrorMessage } from './use-content-error-message';

export type UseContentFormOptions = {
  fields: readonly ContentField[];
  source: Record<string, unknown> | null;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
  onSaved: () => void;
};

export function useContentForm({ fields, source, save, onSaved }: UseContentFormOptions) {
  const errorMessage = useContentErrorMessage();
  const [draft, setDraft] = useState<Draft>(() =>
    source ? draftFromSource(fields, source) : emptyDraft(fields),
  );
  const [errors, setErrors] = useState<DraftErrors>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [isPending, setIsPending] = useState(false);

  const setValue = (key: string, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([k]) => k !== key)));
    setFormError(undefined);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    setFormError(undefined);

    const result = buildPayload(fields, draft);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }

    setIsPending(true);
    try {
      await save(result.payload);
      onSaved();
    } catch (error) {
      if (error instanceof ApiError) setErrors(serverFieldErrors(error.details, fields));
      setFormError(errorMessage(error));
    } finally {
      setIsPending(false);
    }
  };

  return { draft, errors, formError, isPending, setValue, submit };
}
