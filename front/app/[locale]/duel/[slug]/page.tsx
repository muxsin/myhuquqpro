import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/shared/config';
import { routing } from '@/shared/i18n';
import { buildMetadata } from '@/shared/lib';
import { DuelRoomView } from '@/views/duel-room';

type DuelRoomPageProps = Readonly<{
  params: Promise<{ locale: string; slug: string }>;
}>;

export async function generateMetadata({ params }: DuelRoomPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'duel' });
  return buildMetadata({
    locale,
    path: ROUTES.duelRoom(slug),
    title: t('roomMetaTitle'),
    description: t('roomMetaDescription'),
    noindex: true,
  });
}

export default async function DuelRoomPage({ params }: DuelRoomPageProps) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <DuelRoomView slug={slug} />;
}
