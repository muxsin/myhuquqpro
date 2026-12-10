import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { LocaleShell, QueryProvider } from '@/app/providers';
import { getTickerServer } from '@/entities/site';
import { routing } from '@/shared/i18n';
import { HelpButton } from '@/widgets/help-button';
import { MobileTabBar } from '@/widgets/mobile-tab-bar';
import { NewsTicker } from '@/widgets/news-ticker';
import { SiteFooter } from '@/widgets/site-footer';
import { SiteHeader } from '@/widgets/site-header';

type PublicLayoutProps = Readonly<{
  children: ReactNode;
  params: Promise<{ locale: string }>;
}>;

export default async function PublicLayout({ children, params }: PublicLayoutProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const [cookieStore, ticker] = await Promise.all([
    cookies(),
    getTickerServer({ locale }).catch(() => ({ lines: [] })),
  ]);
  const hasAuthCookie = cookieStore.has('mhp_access') || cookieStore.has('mhp_refresh');

  return (
    <NextIntlClientProvider>
      <QueryProvider hasAuthCookie={hasAuthCookie}>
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
  );
}
