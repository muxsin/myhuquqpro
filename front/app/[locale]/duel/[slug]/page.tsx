import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { DuelRoomView } from '@/views/duel-room';

type DuelRoomPageProps = Readonly<{
  params: Promise<{ locale: string; slug: string }>;
}>;

export async function generateMetadata({ params }: DuelRoomPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: 'duel' });
  return {
    title: t('roomMetaTitle'),
    description: t('roomMetaDescription'),
    robots: { index: false, follow: false },
  };
}

export default async function DuelRoomPage({ params }: DuelRoomPageProps) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <DuelRoomView slug={slug} />;
}
