'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { TopicBreakdownItem } from '@/entities/attempt';
import { pickI18nText } from '@/shared/lib';
import { Progress } from '@/shared/ui';

export type TopicBreakdownProps = Readonly<{
  items: readonly TopicBreakdownItem[];
  headingAs?: 'h2' | 'h3' | undefined;
}>;

export function TopicBreakdown({ items, headingAs: Heading = 'h3' }: TopicBreakdownProps) {
  const locale = useLocale();
  const t = useTranslations('practice');

  return (
    <div className="space-y-3">
      <Heading className="text-subtitle-m text-foreground">{t('topicBreakdownTitle')}</Heading>
      <div className="space-y-3">
        {items.map((item, idx) => {
          const topicLabel = item.topicName
            ? pickI18nText(item.topicName, locale)
            : t('scoreLabel');
          const tone =
            item.percent >= 70 ? 'success' : item.percent >= 50 ? 'warning' : 'destructive';

          return (
            <div key={item.topicId ?? `topic-${idx}`} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-body2-s">
                <span className="truncate text-foreground">{topicLabel}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {item.correctCount} / {item.totalCount} ({item.percent}%)
                </span>
              </div>
              <Progress value={item.percent} tone={tone} aria-label={topicLabel} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
