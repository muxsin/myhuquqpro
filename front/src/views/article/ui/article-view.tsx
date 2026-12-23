'use client';

import { ArrowLeft } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArticleMeta,
  buildArticleCanonicalUrl,
  CategoryBadge,
  isArticleCategoryKey,
  type ArticleCardDto,
  type ArticleDetail,
} from '@/entities/article';
import type { ShopItem } from '@/entities/shop-item';
import { CopyLinkButton } from '@/features/copy-link';
import { useStartAttempt } from '@/features/start-attempt';
import { ARTICLE_CATEGORIES, ROUTES } from '@/shared/config';
import { Link, type AppLocale } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { ArticleBody } from '@/widgets/article-body';
import { RelatedArticles } from '@/widgets/related-articles';
import { ShopPicks } from '@/widgets/shop-picks';

export type ArticleViewProps = Readonly<{
  article: ArticleDetail;
  related: readonly ArticleCardDto[];
  materials?: readonly ShopItem[] | undefined;
}>;

export function ArticleView({ article, related, materials = [] }: ArticleViewProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations('articles');

  const resolvedTopicId =
    article.relatedTopicId ??
    (isArticleCategoryKey(article.category)
      ? ARTICLE_CATEGORIES[article.category].defaultRelatedTopicId
      : undefined);

  const { start, isPending } = useStartAttempt({
    kind: 'practice',
    topicId: resolvedTopicId,
    fixedTimerMinutes: 0,
  });

  const canonicalUrl = buildArticleCanonicalUrl(article.slug, locale);
  const hasToc = article.toc.length > 0;

  return (
    <div className="space-y-10">
      <div>
        <Link
          href={ROUTES.articles}
          className="inline-flex items-center gap-1.5 rounded-md text-body2-m text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t('backToList')}</span>
        </Link>
      </div>

      <div
        className={cn(
          hasToc &&
            'lg:grid lg:grid-cols-[minmax(0,45rem)_16rem] lg:items-start lg:justify-between lg:gap-10',
        )}
      >
        <article className="min-w-0 max-w-reading space-y-8">
          <header className="space-y-4 border-b border-border pb-6">
            <CategoryBadge category={article.category} />
            <h1 className="text-h2 text-foreground md:text-h1">{article.title}</h1>
            <p className="text-body-s text-muted-foreground">{article.summary}</p>
            <ArticleMeta
              authorName={article.authorName}
              publishedAt={article.publishedAt}
              readingMinutes={article.readingMinutes}
            />
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {resolvedTopicId ? (
                <Button type="button" loading={isPending} onClick={start}>
                  {t('topicPracticeBtn')}
                </Button>
              ) : null}
              <CopyLinkButton url={canonicalUrl} />
            </div>
          </header>

          <ArticleBody html={article.html} />
        </article>

        {hasToc ? (
          <aside className="hidden lg:sticky lg:top-24 lg:block">
            <nav
              aria-label={t('tocTitle')}
              className="space-y-3 rounded-card border border-border bg-card p-5"
            >
              <h2 className="text-label-m uppercase tracking-wide text-muted-foreground">
                {t('tocTitle')}
              </h2>
              <ul className="space-y-2 text-body2-s">
                {article.toc.map((item) => (
                  <li
                    key={item.id}
                    className={cn(item.level === 3 && 'pl-3', item.level === 4 && 'pl-6')}
                  >
                    <a
                      href={`#${item.id}`}
                      className="block rounded-sm text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      {item.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        ) : null}
      </div>

      <ShopPicks items={materials} limit={3} compact />

      <RelatedArticles articles={related} />
    </div>
  );
}
