'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCheatsheet, type CheatsheetResponse } from '@/entities/cheatsheet';
import { pickI18nText, type I18nText } from '@/shared/lib';
import { EmptyState, ErrorState, SearchInput, Skeleton } from '@/shared/ui';

export type CheatsheetViewProps = Readonly<{
  initialData?: CheatsheetResponse | undefined;
}>;

function matchesField(field: I18nText, query: string, locale: string): boolean {
  return (
    pickI18nText(field, locale).toLowerCase().includes(query) ||
    field.uz.toLowerCase().includes(query)
  );
}

function CheatsheetSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={loadingLabel} className="space-y-4">
      <Skeleton className="h-10 w-full max-w-md rounded-control" />
      <Skeleton className="h-96 w-full rounded-card" />
    </div>
  );
}

export function CheatsheetView({ initialData }: CheatsheetViewProps) {
  const locale = useLocale();
  const t = useTranslations('cheatsheet');
  const tCommon = useTranslations('common');

  const [query, setQuery] = useState('');
  const { items, isPending, isError, refetch } = useCheatsheet({ initialData });

  const sortedItems = [...items].sort((a, b) => a.position - b.position);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredItems = normalizedQuery
    ? sortedItems.filter(
        (item) =>
          matchesField(item.topic, normalizedQuery, locale) ||
          matchesField(item.metric, normalizedQuery, locale) ||
          matchesField(item.rule, normalizedQuery, locale),
      )
    : sortedItems;

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
      </div>

      {isPending ? (
        <CheatsheetSkeleton loadingLabel={tCommon('loading')} />
      ) : isError ? (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} />
      ) : (
        <div className="space-y-4">
          <SearchInput
            value={query}
            onValueChange={setQuery}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchLabel')}
            clearLabel={tCommon('close')}
            className="max-w-md"
          />

          <div className="overflow-hidden rounded-card border border-border bg-card">
            <table className="block w-full border-collapse text-left md:table">
              <thead className="hidden border-b border-border bg-secondary/50 md:table-header-group">
                <tr>
                  <th scope="col" className="px-4 py-3 text-label-m text-muted-foreground">
                    {t('colTopic')}
                  </th>
                  <th scope="col" className="px-4 py-3 text-label-m text-muted-foreground">
                    {t('colMetric')}
                  </th>
                  <th scope="col" className="px-4 py-3 text-label-m text-muted-foreground">
                    {t('colRule')}
                  </th>
                </tr>
              </thead>
              <tbody className="block divide-y divide-border md:table-row-group">
                {filteredItems.length === 0 ? (
                  <tr className="block md:table-row">
                    <td
                      colSpan={3}
                      className="block px-4 py-8 text-center text-body2-s text-muted-foreground md:table-cell"
                    >
                      {t('noMatch')}
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr
                      key={item.id}
                      id={`cs-${item.position}`}
                      className="grid gap-2 p-4 scroll-mt-24 md:table-row md:p-0"
                    >
                      <td className="block md:table-cell md:px-4 md:py-3.5 md:align-top">
                        <span className="mb-0.5 block text-label-m text-muted-foreground md:hidden">
                          {t('colTopic')}
                        </span>
                        <span className="text-body2-m text-foreground">
                          {pickI18nText(item.topic, locale)}
                        </span>
                      </td>
                      <td className="block md:table-cell md:px-4 md:py-3.5 md:align-top">
                        <span className="mb-0.5 block text-label-m text-muted-foreground md:hidden">
                          {t('colMetric')}
                        </span>
                        <span className="text-body2-m text-primary tabular-nums">
                          {pickI18nText(item.metric, locale)}
                        </span>
                      </td>
                      <td className="block md:table-cell md:px-4 md:py-3.5 md:align-top">
                        <span className="mb-0.5 block text-label-m text-muted-foreground md:hidden">
                          {t('colRule')}
                        </span>
                        <span className="text-body2-s text-foreground">
                          {pickI18nText(item.rule, locale)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
