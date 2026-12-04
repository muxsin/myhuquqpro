import { defineRouting } from 'next-intl/routing';

export const LOCALES = ['uz', 'ru', 'en'] as const;

export type AppLocale = (typeof LOCALES)[number];

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: 'uz',
  localePrefix: 'as-needed',
  localeDetection: false,
});
