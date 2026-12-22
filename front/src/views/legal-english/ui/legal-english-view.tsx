'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useLegalEnglish, type LegalEnglishResponse } from '@/entities/legal-term';
import { StartLegalEnTestButton } from '@/features/start-legal-en-test';
import { pickI18nText } from '@/shared/lib';
import { Card, CardContent, EmptyState, ErrorState, Skeleton } from '@/shared/ui';
import { LegalFlashcards } from '@/widgets/legal-flashcards';
import { LegalGlossary } from '@/widgets/legal-glossary';

export type LegalEnglishViewProps = Readonly<{
  initialData?: LegalEnglishResponse | undefined;
}>;

function LegalEnglishSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={loadingLabel} className="space-y-6">
      <Skeleton className="h-56 w-full rounded-card" />
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-card" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-card" />
    </div>
  );
}

export function LegalEnglishView({ initialData }: LegalEnglishViewProps) {
  const locale = useLocale();
  const t = useTranslations('legalEnglish');
  const tCommon = useTranslations('common');

  const { terms, collocations, isPending, isError, refetch } = useLegalEnglish({ initialData });

  const sortedTerms = [...terms].sort((a, b) => a.position - b.position);
  const sortedCollocations = [...collocations].sort((a, b) => a.position - b.position);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-h2 text-foreground">{t('title')}</h1>
          <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
        </div>
        <StartLegalEnTestButton className="shrink-0" />
      </div>

      {isPending ? (
        <LegalEnglishSkeleton loadingLabel={tCommon('loading')} />
      ) : isError ? (
        <ErrorState
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      ) : sortedTerms.length === 0 && sortedCollocations.length === 0 ? (
        <EmptyState title={t('emptyTitle')} />
      ) : (
        <>
          <section aria-labelledby="flashcards-heading" className="space-y-4">
            <h2 id="flashcards-heading" className="text-h3 text-foreground">
              {t('flashcardsTitle')}
            </h2>
            <LegalFlashcards terms={sortedTerms} />
          </section>

          {sortedCollocations.length > 0 ? (
            <section aria-labelledby="collocations-heading" className="space-y-4">
              <h2 id="collocations-heading" className="text-h3 text-foreground">
                {t('collocationsTitle')}
              </h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {sortedCollocations.map((item) => (
                  <Card key={item.id}>
                    <CardContent className="space-y-1.5 p-4">
                      <p className="text-subtitle-m text-foreground">{item.phrase}</p>
                      <p className="text-body2-s text-muted-foreground">
                        {pickI18nText(item.meaning, locale)}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}

          <section aria-labelledby="glossary-heading" className="space-y-4">
            <h2 id="glossary-heading" className="text-h3 text-foreground">
              {t('glossaryTitle')}
            </h2>
            <LegalGlossary terms={sortedTerms} />
          </section>
        </>
      )}
    </div>
  );
}
