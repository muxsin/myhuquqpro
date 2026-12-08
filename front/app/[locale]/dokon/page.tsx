import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getShopItemsServer, normalizeShopFilter, type ShopResponse } from '@/entities/shop-item';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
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
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: {
      canonical: locale === 'uz' ? ROUTES.shop : `/${locale}${ROUTES.shop}`,
      languages: {
        uz: ROUTES.shop,
        ru: `/ru${ROUTES.shop}`,
        en: `/en${ROUTES.shop}`,
      },
    },
  };
}

export default async function ShopPage({ params, searchParams }: ShopPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const resolvedSearchParams = await searchParams;
  const initialCategory = normalizeShopFilter(resolvedSearchParams.category);

  let initialData: ShopResponse | undefined;
  try {
    initialData = await getShopItemsServer({ locale });
  } catch {
    initialData = undefined;
  }

  return <ShopView initialData={initialData} initialCategory={initialCategory} />;
}
