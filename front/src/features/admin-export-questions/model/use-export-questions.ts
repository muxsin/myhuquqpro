'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { exportAdminQuestions, type ExportQuestionsQuery } from '@/entities/admin-question';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';

export const QUESTIONS_EXPORT_FILENAME = 'questions-export.json';

function download(items: readonly unknown[]): void {
  const blob = new Blob([JSON.stringify({ items }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = QUESTIONS_EXPORT_FILENAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function useExportQuestions(query: ExportQuestionsQuery) {
  const t = useTranslations('admin.questions.export');
  const [isPending, setIsPending] = useState(false);

  const run = async () => {
    if (isPending) return;
    setIsPending(true);
    try {
      download(await exportAdminQuestions(query));
      toast.success(t('done'));
    } catch (error) {
      const kind = getApiErrorKind(error);
      if (kind === 'forbidden') toast.error(t('errors.forbidden'));
      else toast.error(kind === 'network' ? t('errors.network') : t('errors.generic'));
    } finally {
      setIsPending(false);
    }
  };

  return { isPending, run };
}
