import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Ga4Analytics } from '@/app/analytics';
import { geologica } from '@/app/fonts/geologica';
import { QueryProvider } from '@/app/providers';
import '@/app/styles/globals.css';
import { routing } from '@/shared/i18n';

export const metadata: Metadata = {
  title: 'MyHuquqPro',
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

type LocaleLayoutProps = Readonly<{
  children: ReactNode;
  params: Promise<{ locale: string }>;
}>;

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <html lang={locale} className={geologica.variable}>
      <body className="bg-canvas font-sans text-body-s text-foreground antialiased">
        <NextIntlClientProvider>
          <QueryProvider>{children}</QueryProvider>
        </NextIntlClientProvider>
        <Ga4Analytics />
      </body>
    </html>
  );
}
