'use client';

import { MessageCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CONTACTS, ROUTES } from '@/shared/config';
import { usePathname } from '@/shared/i18n';
import { cn } from '@/shared/lib';

function isHiddenRoute(pathname: string): boolean {
  return (
    pathname === ROUTES.admin ||
    pathname.startsWith(`${ROUTES.admin}/`) ||
    pathname === ROUTES.dev ||
    pathname.startsWith(`${ROUTES.dev}/`)
  );
}

export function HelpButton() {
  const t = useTranslations('helpButton');
  const pathname = usePathname();

  if (isHiddenRoute(pathname)) {
    return null;
  }

  return (
    <a
      href={CONTACTS.telegramUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'fixed bottom-20 left-4 z-30 md:bottom-6 md:left-6',
        'inline-flex items-center gap-2 rounded-pill bg-primary px-4 py-2.5 text-body2-m text-primary-foreground',
        'transition-colors duration-300 ease-out hover:bg-primary-hover active:bg-primary-press',
        'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
      )}
    >
      <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
      <span>{t('label')}</span>
    </a>
  );
}
