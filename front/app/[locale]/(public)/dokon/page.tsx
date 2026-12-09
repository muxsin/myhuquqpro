import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getShopItemsServer, normalizeShopFilter, type ShopResponse } from '@/entities/shop-item';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
import { ShopView } from '@/views/shop';

type ShopPageProps = Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string | string[] | undefined }>;
}>;

export async function generateMetadata({ params }: ShopPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'shop' });
  return buildMetadata({
    locale,
    path: ROUTES.shop,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function ShopPage({ params, searchParams }: ShopPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [resolvedSearchParams, initialData, tNav] = await Promise.all([
    searchParams,
    getShopItemsServer({ locale }).catch((): ShopResponse | undefined => undefined),
    getTranslations({ locale, namespace: 'nav' }),
  ]);
  const initialCategory = normalizeShopFilter(resolvedSearchParams.category);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('shop'), url: buildLocalePath(ROUTES.shop, locale) },
        ])}
      />
      <ShopView initialData={initialData} initialCategory={initialCategory} />
    </>
  );
}
