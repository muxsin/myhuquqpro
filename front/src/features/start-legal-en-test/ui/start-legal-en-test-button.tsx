'use client';

import { useTranslations } from 'next-intl';
import { LEGAL_EN_QUESTION_COUNT } from '@/shared/config';
import { Button } from '@/shared/ui';
import { useStartLegalEnTest } from '../model/use-start-legal-en-test';

export type StartLegalEnTestButtonProps = Readonly<{
  className?: string | undefined;
}>;

export function StartLegalEnTestButton({ className }: StartLegalEnTestButtonProps) {
  const t = useTranslations('legalEnglish');
  const { start, isPending } = useStartLegalEnTest();

  return (
    <Button type="button" onClick={start} disabled={isPending} className={className}>
      {t('startTest', { count: LEGAL_EN_QUESTION_COUNT })}
    </Button>
  );
}
