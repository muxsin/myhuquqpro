'use client';

import { useTranslations } from 'next-intl';
import { createElement } from 'react';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Badge, Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/shared/ui';
import { getArticleCategoryIcon } from '../lib/category-icons';
import type { ArticleCard as ArticleCardData } from '../model/schemas';
import { ArticleMeta } from './article-meta';
import { CategoryBadge } from './category-badge';

export type ArticleCardProps = Readonly<{
  article: ArticleCardData;
  className?: string | undefined;
}>;

export function ArticleCard({ article, className }: ArticleCardProps) {
  const t = useTranslations('articles');

  return (
    <Link
      href={ROUTES.articleDetail(article.slug)}
      className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      <Card
        className={cn(
          'flex h-full flex-col justify-between transition-colors duration-200 hover:border-primary/40',
          className,
        )}
      >
        <CardHeader className="gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
              {createElement(getArticleCategoryIcon(article.category), {
                className: 'size-5',
                'aria-hidden': true,
              })}
            </span>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <CategoryBadge category={article.category} size="sm" />
              <Badge variant="neutral" size="sm" className="tabular-nums">
                {t('readingMinutes', { minutes: article.readingMinutes })}
              </Badge>
            </div>
          </div>

          <div className="space-y-1.5">
            <CardTitle className="leading-snug">{article.title}</CardTitle>
            <CardDescription className="line-clamp-3">{article.summary}</CardDescription>
          </div>
        </CardHeader>

        <CardFooter className="pt-0">
          <ArticleMeta
            authorName={article.authorName}
            publishedAt={article.publishedAt}
            readingMinutes={article.readingMinutes}
            showReadingMinutes={false}
          />
        </CardFooter>
      </Card>
    </Link>
  );
}
