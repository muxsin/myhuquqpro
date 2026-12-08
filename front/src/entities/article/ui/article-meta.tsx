'use client';

import { useTranslations } from 'next-intl';
import { cn, formatShortDate } from '@/shared/lib';

export type ArticleMetaProps = Readonly<{
  authorName: string;
  publishedAt: string | null;
  readingMinutes: number;
  showReadingMinutes?: boolean | undefined;
  className?: string | undefined;
}>;

export function ArticleMeta({
  authorName,
  publishedAt,
  readingMinutes,
  showReadingMinutes = true,
  className,
}: ArticleMetaProps) {
  const t = useTranslations('articles');
  const formattedDate = publishedAt ? formatShortDate(publishedAt) : '';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 text-body2-s text-muted-foreground',
        className,
      )}
    >
      <span>{authorName}</span>
      {formattedDate ? (
        <>
          <span aria-hidden="true">·</span>
          <time dateTime={publishedAt ?? undefined} className="tabular-nums">
            {formattedDate}
          </time>
        </>
      ) : null}
      {showReadingMinutes ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{t('readingMinutes', { minutes: readingMinutes })}</span>
        </>
      ) : null}
    </div>
  );
}
