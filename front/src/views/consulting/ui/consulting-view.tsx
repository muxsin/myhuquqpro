'use client';

import { CheckCircle2, ExternalLink, MessageCircle, Phone } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useConsulting, useLaws, type ConsultingResponse, type LawsResponse } from '@/entities/law';
import { CONTACTS, LEX_UZ_URL } from '@/shared/config';
import { pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';

export type ConsultingViewProps = Readonly<{
  initialConsulting?: ConsultingResponse | undefined;
  initialLaws?: LawsResponse | undefined;
}>;

const SERVICE_KEYS = ['item1', 'item2', 'item3', 'item4'] as const;

function CasesSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={loadingLabel}
      className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-36 w-full rounded-card" />
      ))}
    </div>
  );
}

function LawsSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={loadingLabel} className="space-y-2">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-14 w-full rounded-control" />
      ))}
    </div>
  );
}

export function ConsultingView({ initialConsulting, initialLaws }: ConsultingViewProps) {
  const locale = useLocale();
  const t = useTranslations('consulting');
  const tCommon = useTranslations('common');

  const consultingQuery = useConsulting({ initialData: initialConsulting });
  const lawsQuery = useLaws({ initialData: initialLaws });

  const cases = [...consultingQuery.cases].sort((a, b) => a.position - b.position);
  const laws = [...lawsQuery.items].sort((a, b) => a.position - b.position);

  return (
    <div className="space-y-8">
      <Card>
        <CardContent className="space-y-5 p-6">
          <div className="space-y-2">
            <h1 className="text-h2 text-foreground">{t('title')}</h1>
            <p className="text-body-s text-muted-foreground">{t('subtitle')}</p>
          </div>

          <div className="flex flex-col gap-4 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-subtitle-m text-foreground">{CONTACTS.lawyerName}</p>
              <p className="text-body2-s text-muted-foreground">{t('lawyerRole')}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild size="sm">
                <a href={CONTACTS.telegramUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>{t('writeTelegram')}</span>
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={CONTACTS.phoneHref}>
                  <Phone className="size-4" aria-hidden="true" />
                  <span className="tabular-nums">{CONTACTS.phoneDisplay}</span>
                </a>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="services-heading" className="space-y-4">
        <h2 id="services-heading" className="text-h3 text-foreground">
          {t('servicesTitle')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {SERVICE_KEYS.map((key) => (
            <Card key={key}>
              <CardContent className="flex items-start gap-3 p-4">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
                <p className="text-body2-m text-foreground">{t(`services.${key}`)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="cases-heading" className="space-y-4">
        <h2 id="cases-heading" className="text-h3 text-foreground">
          {t('casesTitle')}
        </h2>
        {consultingQuery.isPending ? (
          <CasesSkeleton loadingLabel={tCommon('loading')} />
        ) : consultingQuery.isError ? (
          <ErrorState
            title={t('loadError')}
            retryLabel={tCommon('retry')}
            onRetry={() => void consultingQuery.refetch()}
          />
        ) : cases.length === 0 ? (
          <EmptyState title={t('emptyTitle')} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {cases.map((item) => (
              <Card key={item.id}>
                <CardHeader className="space-y-2 pb-3">
                  <Badge variant="info" size="sm" className="w-fit">
                    {pickI18nText(item.badge, locale)}
                  </Badge>
                  <CardTitle className="text-subtitle-m">
                    {pickI18nText(item.title, locale)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-label-m text-muted-foreground">{t('solutionLabel')}</p>
                  <p className="mt-1 text-body2-s text-foreground">
                    {pickI18nText(item.solution, locale)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="laws-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="laws-heading" className="text-h3 text-foreground">
            {t('lawsTitle')}
          </h2>
          <Button asChild variant="outline" size="sm">
            <a href={LEX_UZ_URL} target="_blank" rel="noopener noreferrer">
              <span>{t('openLexUz')}</span>
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          </Button>
        </div>

        {lawsQuery.isPending ? (
          <LawsSkeleton loadingLabel={tCommon('loading')} />
        ) : lawsQuery.isError ? (
          <ErrorState
            title={t('loadError')}
            retryLabel={tCommon('retry')}
            onRetry={() => void lawsQuery.refetch()}
          />
        ) : laws.length === 0 ? (
          <EmptyState title={t('emptyTitle')} />
        ) : (
          <ol className="divide-y divide-border overflow-hidden rounded-card border border-border bg-card">
            {laws.map((law, index) => (
              <li
                key={law.id}
                id={`law-${law.position}`}
                className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 scroll-mt-24"
              >
                <div className="flex min-w-0 items-baseline gap-3">
                  <span className="shrink-0 text-label-m text-muted-foreground tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="text-body2-m text-foreground">
                    {pickI18nText(law.title, locale)}
                  </span>
                </div>
                <Badge variant="neutral" size="sm" className="tabular-nums">
                  {law.number}
                </Badge>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
