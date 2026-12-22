'use client';

import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useLandingPage, type LandingPageResponse } from '@/entities/site';
import { CONTACTS, LANDING_SLUGS, ROUTES, type LandingSlug } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';

export type LandingViewProps = Readonly<{
  slug: LandingSlug;
  initialLanding?: LandingPageResponse | undefined;
}>;

export function LandingView({ slug, initialLanding }: LandingViewProps) {
  const locale = useLocale();
  const t = useTranslations('landing');
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');

  const query = useLandingPage(slug, { initialData: initialLanding });

  if (query.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-reading space-y-6"
      >
        <Skeleton className="h-52 w-full rounded-card" />
        <Skeleton className="h-40 w-full rounded-card" />
        <Skeleton className="h-40 w-full rounded-card" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="mx-auto w-full max-w-reading">
        <ErrorState
          titleAs="h1"
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const item = query.data?.item;
  if (!item || item.blocks.length === 0) {
    return (
      <div className="mx-auto w-full max-w-reading">
        <EmptyState
          titleAs="h1"
          title={t('emptyTitle')}
          action={
            <Button asChild variant="outline">
              <Link href={ROUTES.tests}>{tNav('tests')}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const otherSlugs = LANDING_SLUGS.filter((candidate) => candidate !== slug);

  return (
    <div className="mx-auto w-full max-w-reading space-y-8">
      <Card>
        <CardContent className="space-y-5 p-6">
          <Badge variant="info" size="sm" className="w-fit">
            {pickI18nText(item.pill, locale)}
          </Badge>
          <div className="space-y-2">
            <h1 className="text-h2 text-foreground md:text-h1">{pickI18nText(item.h1, locale)}</h1>
            <p className="text-body-s text-muted-foreground">{pickI18nText(item.lead, locale)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
            <Button asChild size="sm">
              <Link href={ROUTES.tests}>{tNav('tests')}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={ROUTES.articles}>{tNav('articles')}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={ROUTES.consulting}>{tNav('consulting')}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={CONTACTS.telegramUrl} target="_blank" rel="noopener noreferrer">
                {t('telegramLink')}
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {item.blocks.map((block, index) => (
          <Card key={index}>
            <CardHeader className="pb-3">
              <h2 className="text-h3 text-foreground">{pickI18nText(block.heading, locale)}</h2>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="whitespace-pre-line text-body-s text-foreground">
                {pickI18nText(block.body, locale)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <section aria-labelledby="related-landings-heading" className="space-y-3">
        <h2 id="related-landings-heading" className="text-h3 text-foreground">
          {t('relatedTitle')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {otherSlugs.map((otherSlug) => (
            <a
              key={otherSlug}
              href={`/${otherSlug}.html`}
              className="flex items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-body2-m text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <span>{t(`slugs.${otherSlug}`)}</span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
