import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getLecturesServer, type LecturesResponse } from '@/entities/lecture';
import { getShopItemsServer, type ShopItem } from '@/entities/shop-item';
import { AUDIO_CHANNEL_SHOP_ITEM_ID, ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildPublicPageMetadata } from '@/shared/lib';
import { AudioView } from '@/views/audio';

type AudioPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: AudioPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'audio' });
  return buildPublicPageMetadata({
    path: ROUTES.audio,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function AudioPage({ params }: AudioPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [lecturesResult, shopResult] = await Promise.allSettled([
    getLecturesServer({ locale }),
    getShopItemsServer({ locale }),
  ]);

  const initialData: LecturesResponse | undefined =
    lecturesResult.status === 'fulfilled' ? lecturesResult.value : undefined;
  const audioChannelItem: ShopItem | undefined =
    shopResult.status === 'fulfilled'
      ? shopResult.value.items.find((item) => item.id === AUDIO_CHANNEL_SHOP_ITEM_ID)
      : undefined;

  return <AudioView initialData={initialData} audioChannelItem={audioChannelItem} />;
}
