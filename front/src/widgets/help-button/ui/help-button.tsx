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
    pathname.startsWith(`${ROUTES.dev}/`) ||
    pathname.startsWith(ROUTES.testAttempt(''))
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
      aria-label={t('label')}
      title={t('label')}
      className={cn(
        'fixed bottom-20 left-4 z-30 md:bottom-6 md:left-6',
        'inline-flex size-11 items-center justify-center rounded-pill bg-primary text-body2-m text-primary-foreground',
        'wide:size-auto wide:gap-2 wide:px-4 wide:py-2.5',
        'transition-colors duration-300 ease-out hover:bg-primary-hover active:bg-primary-press',
        'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
      )}
    >
      <MessageCircle className="size-5 shrink-0 wide:size-4" aria-hidden="true" />
      <span className="hidden wide:inline">{t('label')}</span>
    </a>
  );
}
