'use client';

import { useLocale } from 'next-intl';
import { createElement, type ReactNode } from 'react';
import { Link } from '@/shared/i18n';
import { cn, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Progress,
} from '@/shared/ui';
import { getTopicIcon } from '../lib/topic-icons';
import type { TopicSummary } from '../model/schemas';

export type TopicCardProps = Readonly<{
  topic: TopicSummary;
  questionCountLabel: string;
  progressPercent?: number | undefined;
  progressLabel?: string | undefined;
  href?: string | undefined;
  actionSlot?: ReactNode | undefined;
  className?: string | undefined;
}>;

export function TopicCard({
  topic,
  questionCountLabel,
  progressPercent,
  progressLabel,
  href,
  actionSlot,
  className,
}: TopicCardProps) {
  const locale = useLocale();
  const title = pickI18nText(topic.name, locale);
  const description = pickI18nText(topic.description, locale);
  const hasProgress = progressPercent !== undefined;

  const card = (
    <Card
      className={cn(
        'flex h-full flex-col justify-between transition-colors duration-200',
        href && !actionSlot && 'hover:border-primary/40',
        className,
      )}
    >
      <CardHeader className="gap-3">
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
            {createElement(getTopicIcon(topic.icon), {
              className: 'size-5',
              'aria-hidden': true,
            })}
          </span>
          <Badge variant="neutral" className="tabular-nums">
            {questionCountLabel}
          </Badge>
        </div>
        <div className="space-y-1">
          <CardTitle className="leading-snug">{title}</CardTitle>
          <CardDescription className="line-clamp-2">{description}</CardDescription>
        </div>
      </CardHeader>

      {hasProgress || actionSlot ? (
        <CardContent className="space-y-3 pt-0">
          {hasProgress ? (
            <Progress value={progressPercent} aria-label={progressLabel ?? title} />
          ) : null}
          {actionSlot}
        </CardContent>
      ) : null}
    </Card>
  );

  if (href && !actionSlot) {
    return (
      <Link
        href={href}
        className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {card}
      </Link>
    );
  }

  return card;
}
