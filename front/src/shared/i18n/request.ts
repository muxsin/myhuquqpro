import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import type { Messages } from './messages';
import { routing, type AppLocale } from './routing';

const MESSAGE_LOADERS: Record<AppLocale, () => Promise<{ default: Messages }>> = {
  uz: () => import('./messages/uz.json'),
  ru: () => import('./messages/ru.json'),
  en: () => import('./messages/en.json'),
};

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale: AppLocale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const { default: messages } = await MESSAGE_LOADERS[locale]();

  return {
    locale,
    messages,
  };
});
