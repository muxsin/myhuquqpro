import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getLecturesServer, type LecturesResponse } from '@/entities/lecture';
import { getShopItemsServer, type ShopItem, type ShopResponse } from '@/entities/shop-item';
import { AUDIO_CHANNEL_SHOP_ITEM_ID, ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { breadcrumbJsonLd, buildLocalePath, buildMetadata, JsonLd } from '@/shared/lib';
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
  return buildMetadata({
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

  const [initialData, shopResult, tNav] = await Promise.all([
    getLecturesServer({ locale }).catch((): LecturesResponse | undefined => undefined),
    getShopItemsServer({ locale }).catch((): ShopResponse | undefined => undefined),
    getTranslations({ locale, namespace: 'nav' }),
  ]);

  const audioChannelItem: ShopItem | undefined = shopResult?.items.find(
    (item) => item.id === AUDIO_CHANNEL_SHOP_ITEM_ID,
  );

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tNav('home'), url: buildLocalePath(ROUTES.home, locale) },
          { name: tNav('audio'), url: buildLocalePath(ROUTES.audio, locale) },
        ])}
      />
      <AudioView initialData={initialData} audioChannelItem={audioChannelItem} />
    </>
  );
}
