import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';

type LocaleHomePageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function LocaleHomePage({ params }: LocaleHomePageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const t = await getTranslations('home');

  return (
    <main className="mx-auto max-w-content px-4 py-8 md:px-6 lg:px-8">
      <h1 className="text-h1 text-foreground">{t('title')}</h1>
      <p className="mt-2 text-body-s text-muted-foreground">{t('subtitle')}</p>
    </main>
  );
}
