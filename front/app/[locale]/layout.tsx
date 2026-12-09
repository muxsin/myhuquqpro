import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Ga4Analytics } from '@/app/analytics';
import { geologica } from '@/app/fonts/geologica';
import { LocaleShell, QueryProvider } from '@/app/providers';
import '@/app/styles/globals.css';
import { ROUTES, SITE_NAME } from '@/shared/config';
import { getTickerServer } from '@/entities/site';
import { routing } from '@/shared/i18n';
import { HelpButton } from '@/widgets/help-button';
import { MobileTabBar } from '@/widgets/mobile-tab-bar';
import { NewsTicker } from '@/widgets/news-ticker';
import { SiteFooter } from '@/widgets/site-footer';
import { SiteHeader } from '@/widgets/site-header';

const LOCALE_PREFIX_RE = /^\/(?:uz|ru|en)(?=\/|$)/;

function isStandaloneDevPath(pathname: string | null): boolean {
  if (!pathname) {
    return false;
  }
  const stripped = pathname.replace(LOCALE_PREFIX_RE, '') || '/';
  return stripped === ROUTES.dev || stripped.startsWith(`${ROUTES.dev}/`);
}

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
  const requestHeaders = await headers();
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  const pathname = requestHeaders.get('x-pathname');

  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  if (isStandaloneDevPath(pathname)) {
    return (
      <html lang={locale} className={geologica.variable}>
        <body className="bg-canvas font-sans text-body-s text-foreground antialiased">
          {children}
          <Ga4Analytics nonce={nonce} />
        </body>
      </html>
    );
  }

  const ticker = await getTickerServer({ locale }).catch(() => ({ lines: [] }));

  return (
    <html lang={locale} className={geologica.variable}>
      <body className="bg-canvas font-sans text-body-s text-foreground antialiased">
        <NextIntlClientProvider>
          <QueryProvider>
            <LocaleShell
              header={
                <>
                  <SiteHeader />
                  <NewsTicker lines={ticker.lines} />
                </>
              }
              footer={
                <>
                  <SiteFooter />
                  <MobileTabBar />
                </>
              }
              helpButton={<HelpButton />}
            >
              {children}
            </LocaleShell>
          </QueryProvider>
        </NextIntlClientProvider>
        <Ga4Analytics nonce={nonce} />
      </body>
    </html>
  );
}
