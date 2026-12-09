'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { ADMIN_SECTIONS, isAdminSectionActive } from '../model/sections';

export type AdminSidebarNavProps = {
  onNavigate?: (() => void) | undefined;
};

export function AdminSidebarNav({ onNavigate }: AdminSidebarNavProps) {
  const t = useTranslations('admin');
  const pathname = usePathname();

  return (
    <nav aria-label={t('navLabel')} className="flex flex-col gap-1">
      {ADMIN_SECTIONS.map((section) => {
        const active = isAdminSectionActive(pathname, section.href);
        return (
          <Link
            key={section.key}
            href={section.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-control px-3 py-2 text-body2-m transition-colors duration-300 ease-out',
              'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
              active
                ? 'bg-primary-soft text-primary-soft-foreground'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            {t(`sections.${section.key}`)}
          </Link>
        );
      })}
    </nav>
  );
}
