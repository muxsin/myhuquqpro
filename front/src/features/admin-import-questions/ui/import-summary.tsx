'use client';

import { useTranslations } from 'next-intl';
import type { ImportQuestionsResponse } from '@/entities/admin-question';

const ERRORS_SHOWN = 50;

type ImportSummaryProps = {
  result: ImportQuestionsResponse;
};

export function ImportSummary({ result }: ImportSummaryProps) {
  const t = useTranslations('admin.questions.import');
  const shown = result.errors.slice(0, ERRORS_SHOWN);

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-3 gap-3 text-center">
        {(['create', 'update', 'unchanged'] as const).map((key) => (
          <div key={key} className="rounded-control border border-border bg-canvas px-3 py-2.5">
            <dt className="text-label-s text-muted-foreground">{t(`summary.${key}`)}</dt>
            <dd className="text-subtitle-m text-foreground tabular-nums">{result[key]}</dd>
          </div>
        ))}
      </dl>
      {result.errors.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-label-m text-destructive">
            {t('errorsTitle', { count: result.errors.length })}
          </p>
          <ul
            aria-label={t('errorsList')}
            className="flex max-h-64 flex-col gap-1.5 overflow-y-auto rounded-control border border-border p-3"
          >
            {shown.map((item, index) => (
              <li
                key={`${item.index}-${item.path}-${index}`}
                className="text-body2-s text-foreground"
              >
                {t('errorRow', {
                  row: item.index + 1,
                  path: item.path || '-',
                  message: item.message,
                })}
              </li>
            ))}
          </ul>
          {result.errors.length > ERRORS_SHOWN ? (
            <p className="text-label-s text-muted-foreground">
              {t('errorsMore', { count: result.errors.length - ERRORS_SHOWN })}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
