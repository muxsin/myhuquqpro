'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { isArticleCategoryKey, type AdminArticleListItem } from '@/entities/article';
import { ARTICLE_CATEGORIES, ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { pickI18nText } from '@/shared/lib';
import { Badge, DataTable, type DataTableColumn } from '@/shared/ui';

type AdminArticlesTableProps = {
  items: readonly AdminArticleListItem[];
  loading: boolean;
};

export function AdminArticlesTable({ items, loading }: AdminArticlesTableProps) {
  const t = useTranslations('admin.articles');
  const tCategories = useTranslations('articles');
  const locale = useLocale();
  const format = useFormatter();

  const columns: readonly DataTableColumn<AdminArticleListItem>[] = [
    {
      id: 'title',
      header: t('columns.title'),
      cell: (row) => (
        <Link
          href={ROUTES.adminArticle(row.id)}
          className="text-body2-m text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {pickI18nText(row.title, locale)}
        </Link>
      ),
      cellClassName: 'max-w-md',
    },
    {
      id: 'category',
      header: t('columns.category'),
      cell: (row) =>
        isArticleCategoryKey(row.category)
          ? tCategories(ARTICLE_CATEGORIES[row.category].labelKey)
          : row.category,
    },
    {
      id: 'status',
      header: t('columns.status'),
      cell: (row) => (
        <Badge variant={row.status === 'published' ? 'success' : 'neutral'}>
          {t(`status.${row.status}`)}
        </Badge>
      ),
    },
    {
      id: 'updated',
      header: t('columns.updated'),
      cell: (row) =>
        format.dateTime(new Date(row.updatedAt), {
          dateStyle: 'medium',
          timeZone: 'Asia/Tashkent',
        }),
      cellClassName: 'whitespace-nowrap tabular-nums',
    },
  ];

  return (
    <DataTable
      caption={t('title')}
      columns={columns}
      data={items}
      loading={loading}
      loadingRows={8}
      getRowKey={(row) => row.id}
    />
  );
}
