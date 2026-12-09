'use client';

import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ExportQuestionsQuery } from '@/entities/admin-question';
import { Button } from '@/shared/ui';
import { useExportQuestions } from '../model/use-export-questions';

type ExportQuestionsButtonProps = {
  query: ExportQuestionsQuery;
};

export function ExportQuestionsButton({ query }: ExportQuestionsButtonProps) {
  const t = useTranslations('admin.questions.export');
  const { isPending, run } = useExportQuestions(query);

  return (
    <Button variant="outline" loading={isPending} onClick={() => void run()}>
      <Download className="size-4.5" aria-hidden="true" />
      <span>{t('open')}</span>
    </Button>
  );
}
