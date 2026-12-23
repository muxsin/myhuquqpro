'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import { useStartAttempt } from '@/features/start-attempt';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { pickI18nText } from '@/shared/lib';
import { Badge, Button } from '@/shared/ui';
import type { KnownTopic } from '../model/weak-topics';

export type WeakTopicRowProps = Readonly<{
  topic: KnownTopic;
  articleSlug?: string | undefined;
}>;

export function WeakTopicRow({ topic, articleSlug }: WeakTopicRowProps) {
  const locale = useLocale();
  const t = useTranslations('nextSteps');
  const nameId = useId();
  const { start, isPending } = useStartAttempt({
    kind: 'practice',
    topicId: topic.topicId,
    fixedTimerMinutes: 30,
  });

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0 space-y-1.5">
        <p id={nameId} className="text-body-l text-foreground">
          {pickI18nText(topic.topicName, locale)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={topic.percent < 50 ? 'destructive' : 'warning'}
            size="sm"
            className="tabular-nums"
          >
            {topic.percent}%
          </Badge>
          <span className="text-body2-s text-muted-foreground tabular-nums">
            {t('score', { correct: topic.correctCount, total: topic.totalCount })}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 sm:flex-row-reverse sm:items-center">
        <Button
          type="button"
          variant="soft"
          loading={isPending}
          onClick={start}
          aria-describedby={nameId}
        >
          {t('topicTest')}
        </Button>
        {articleSlug ? (
          <Button asChild variant="ghost">
            <Link href={ROUTES.articleDetail(articleSlug)} aria-describedby={nameId}>
              {t('readArticle')}
            </Link>
          </Button>
        ) : null}
      </div>
    </li>
  );
}
