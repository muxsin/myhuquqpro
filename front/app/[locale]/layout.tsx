import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Ga4Analytics } from '@/app/analytics';
import { geologica } from '@/app/fonts/geologica';
import '@/app/styles/globals.css';
import { SITE_NAME } from '@/shared/config/constants';
import { routing } from '@/shared/i18n/routing';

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

  return (
    <html lang={locale} className={geologica.variable}>
      <body className="bg-canvas font-sans text-body-s text-foreground antialiased">
        {children}
        <Ga4Analytics nonce={nonce} />
      </body>
    </html>
  );
}
