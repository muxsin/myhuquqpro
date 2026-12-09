import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Ga4Analytics } from '@/app/analytics';
import { geologica } from '@/app/fonts/geologica';
import { HideOnAdmin, QueryProvider } from '@/app/providers';
import '@/app/styles/globals.css';
import { SITE_NAME } from '@/shared/config';
import { getTickerServer } from '@/entities/site';
import { routing } from '@/shared/i18n';
import { HelpButton } from '@/widgets/help-button';
import { MobileTabBar } from '@/widgets/mobile-tab-bar';
import { NewsTicker } from '@/widgets/news-ticker';
import { SiteFooter } from '@/widgets/site-footer';
import { SiteHeader } from '@/widgets/site-header';

export const metadata: Metadata = {
  title: SITE_NAME,
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

type LocaleLayoutProps = Readonly<{
  children: ReactNode;
  params: Promise<{ locale: string }>;
}>;

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  await connection();
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const ticker = await getTickerServer({ locale }).catch(() => ({ lines: [] }));

  return (
    <html lang={locale} className={geologica.variable}>
      <body className="bg-canvas font-sans text-body-s text-foreground antialiased">
        <NextIntlClientProvider>
          <QueryProvider>
            <div className="flex min-h-screen flex-col">
              <HideOnAdmin>
                <SiteHeader />
                <NewsTicker lines={ticker.lines} />
              </HideOnAdmin>
              <main className="mx-auto w-full max-w-content flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-8">
                {children}
              </main>
              <HideOnAdmin>
                <SiteFooter />
                <MobileTabBar />
              </HideOnAdmin>
              <HelpButton />
            </div>
          </QueryProvider>
        </NextIntlClientProvider>
        <Ga4Analytics nonce={nonce} />
      </body>
    </html>
  );
}
