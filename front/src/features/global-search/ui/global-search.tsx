'use client';

import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/shared/api';
import { SEARCH_DEBOUNCE_MS } from '@/shared/config';
import { Link, type AppLocale } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  SearchInput,
  Skeleton,
} from '@/shared/ui';
import { SEARCH_QUERY_MAX, SEARCH_QUERY_MIN } from '../model/schemas';
import { useGlobalSearch } from '../model/use-global-search';

export const QUICK_SEARCH_CHIPS = ['Konstitutsiya', 'Mehnat', 'Oila', 'Jinoyat', 'muddat'] as const;

export type GlobalSearchProps = Readonly<{
  initialQuery?: string | undefined;
  className?: string | undefined;
}>;

const RESULT_LINK_CLASS =
  'flex items-start justify-between gap-3 rounded-control border border-border bg-canvas px-3.5 py-2.5 text-body2-s text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring';

export function GlobalSearch({ initialQuery = '', className }: GlobalSearchProps) {
  const t = useTranslations('search');
  const tCommon = useTranslations('common');
  const locale = useLocale() as AppLocale;
  const [inputValue, setInputValue] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery.trim());

  const { data, isLoading, isError, error, refetch } = useGlobalSearch(submittedQuery, locale);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittedQuery(inputValue.trim());
  };

  const handleChipClick = (chip: string) => {
    setInputValue(chip);
    setSubmittedQuery(chip);
  };

  const trimmedQuery = submittedQuery.trim();
  const hasMinQuery = trimmedQuery.length >= SEARCH_QUERY_MIN;
  const isRateLimited = error instanceof ApiError && error.status === 429;
  const hasResults = Boolean(
    data &&
    (data.questions.length > 0 ||
      data.cheatsheet.length > 0 ||
      data.laws.length > 0 ||
      data.articles.length > 0 ||
      data.terms.length > 0),
  );

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-3">
          <SearchInput
            id="global-search"
            name="q"
            value={inputValue}
            debounceMs={SEARCH_DEBOUNCE_MS}
            maxLength={SEARCH_QUERY_MAX}
            aria-label={t('inputLabel')}
            placeholder={t('placeholder')}
            clearLabel={t('clear')}
            onValueChange={setInputValue}
            onSearch={(next) => setSubmittedQuery(next.trim())}
          />

          <div className="flex flex-wrap items-center gap-2" aria-label={t('quickLabel')}>
            {QUICK_SEARCH_CHIPS.map((chip) => {
              const active = trimmedQuery.toLowerCase() === chip.toLowerCase();
              return (
                <Button
                  key={chip}
                  type="button"
                  size="sm"
                  variant={active ? 'soft' : 'secondary'}
                  className="rounded-pill"
                  onClick={() => handleChipClick(chip)}
                >
                  {chip}
                </Button>
              );
            })}
          </div>
        </form>

        {!hasMinQuery ? (
          <p className="text-body2-s text-muted-foreground">{t('minLengthHint')}</p>
        ) : isLoading ? (
          <div role="status" aria-label={tCommon('loading')} className="space-y-3">
            <Skeleton className="h-5 w-32 rounded-sm" />
            <Skeleton className="h-12 w-full rounded-control" />
            <Skeleton className="h-12 w-full rounded-control" />
            <Skeleton className="h-12 w-full rounded-control" />
          </div>
        ) : isError ? (
          <ErrorState
            title={isRateLimited ? t('rateLimitTitle') : t('errorTitle')}
            description={isRateLimited ? t('rateLimitDescription') : t('errorDescription')}
            retryLabel={tCommon('retry')}
            onRetry={() => void refetch()}
          />
        ) : !hasResults ? (
          <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
        ) : data ? (
          <div className="space-y-5">
            {data.questions.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-label-m text-muted-foreground">{t('groups.questions')}</h3>
                <ul className="space-y-2">
                  {data.questions.map((item) => (
                    <li key={item.id}>
                      <Link href={item.link} className={RESULT_LINK_CLASS}>
                        <span className="min-w-0 flex-1 text-body2-m text-foreground">
                          {item.title}
                        </span>
                        <ArrowRight
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {data.cheatsheet.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-label-m text-muted-foreground">{t('groups.cheatsheet')}</h3>
                <ul className="space-y-2">
                  {data.cheatsheet.map((item) => (
                    <li key={item.id}>
                      <Link href={item.link} className={RESULT_LINK_CLASS}>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-body2-m text-foreground">{item.title}</p>
                          <p className="text-label-s text-muted-foreground">{item.rule}</p>
                        </div>
                        <ArrowRight
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {data.laws.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-label-m text-muted-foreground">{t('groups.laws')}</h3>
                <ul className="space-y-2">
                  {data.laws.map((item) => (
                    <li key={item.id}>
                      <Link href={item.link} className={RESULT_LINK_CLASS}>
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <Badge variant="neutral" size="sm" className="mt-0.5 shrink-0">
                            {item.number}
                          </Badge>
                          <span className="min-w-0 flex-1 text-body2-m text-foreground">
                            {item.title}
                          </span>
                        </div>
                        <ArrowRight
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {data.articles.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-label-m text-muted-foreground">{t('groups.articles')}</h3>
                <ul className="space-y-2">
                  {data.articles.map((item) => (
                    <li key={item.id}>
                      <Link href={item.link} className={RESULT_LINK_CLASS}>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-body2-m text-foreground">{item.title}</p>
                          <p className="line-clamp-2 text-label-s text-muted-foreground">
                            {item.summary}
                          </p>
                        </div>
                        <ArrowRight
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {data.terms.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-label-m text-muted-foreground">{t('groups.terms')}</h3>
                <ul className="space-y-2">
                  {data.terms.map((item) => (
                    <li key={item.id}>
                      <Link href={item.link} className={RESULT_LINK_CLASS}>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-body2-m text-foreground">{item.title}</span>
                            <Badge variant="info" size="sm">
                              {item.category}
                            </Badge>
                          </div>
                          <p className="text-label-s text-muted-foreground">{item.translation}</p>
                        </div>
                        <ArrowRight
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
