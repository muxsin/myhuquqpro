'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { adminTopicKeys } from '@/entities/admin-topic';
import { useAdminQuestionMutations, type ImportQuestionsResponse } from '@/entities/admin-question';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import { readImportFile } from './read-import-file';

export function useImportQuestions(onApplied: () => void) {
  const t = useTranslations('admin.questions.import');
  const queryClient = useQueryClient();
  const { importItems } = useAdminQuestionMutations();
  const [fileName, setFileName] = useState<string | null>(null);
  const [items, setItems] = useState<unknown[] | null>(null);
  const [result, setResult] = useState<ImportQuestionsResponse | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [reading, setReading] = useState(false);

  const reset = () => {
    setFileName(null);
    setItems(null);
    setResult(null);
    setError(undefined);
    setReading(false);
    importItems.reset();
  };

  const describeError = (cause: unknown): string => {
    const kind = getApiErrorKind(cause);
    if (kind === 'forbidden') return t('errors.forbidden');
    if (kind === 'rateLimited') return t('errors.rateLimited');
    if (kind === 'network') return t('errors.network');
    if (kind === 'validation') return t('errors.validation');
    return t('errors.generic');
  };

  const pickFile = async (file: File) => {
    setError(undefined);
    setResult(null);
    setItems(null);
    setFileName(file.name);
    setReading(true);
    const read = await readImportFile(file);
    setReading(false);
    if (!read.ok) {
      setError(t(`fileErrors.${read.error}`));
      return;
    }
    setItems(read.items);
    try {
      setResult(await importItems.mutateAsync({ items: read.items, dryRun: true }));
    } catch (cause) {
      setError(describeError(cause));
    }
  };

  const confirm = async () => {
    if (!items) return;
    setError(undefined);
    try {
      const applied = await importItems.mutateAsync({ items, dryRun: false });
      setResult(applied);
      if (applied.applied) {
        await queryClient.invalidateQueries({ queryKey: adminTopicKeys.all });
        toast.success(t('done', { create: applied.create, update: applied.update }));
        onApplied();
      }
    } catch (cause) {
      setError(describeError(cause));
    }
  };

  const canConfirm =
    result !== null && result.errors.length === 0 && result.create + result.update > 0;

  return {
    fileName,
    result,
    error,
    canConfirm,
    isChecking: reading || (importItems.isPending && importItems.variables?.dryRun === true),
    isApplying: importItems.isPending && importItems.variables?.dryRun === false,
    pickFile,
    confirm,
    reset,
  };
}
