'use client';

import { BookOpen, FileCheck2, Home, ShoppingBag, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link, usePathname } from '@/shared/i18n';
import { cn } from '@/shared/lib';

const TAB_ITEMS = [
  { key: 'home' as const, href: ROUTES.home, icon: Home },
  { key: 'tests' as const, href: ROUTES.tests, icon: FileCheck2 },
  { key: 'articles' as const, href: ROUTES.articles, icon: BookOpen },
  { key: 'shop' as const, href: ROUTES.shop, icon: ShoppingBag },
  { key: 'profile' as const, href: ROUTES.profile, icon: User },
] as const;

function isTabActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileTabBar() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  return (
    <nav
      aria-label={t('mobileLabel')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card md:hidden"
    >
      <ul className="flex gap-0.5 px-1 py-1.5">
        {TAB_ITEMS.map((item) => {
          const active = isTabActive(pathname, item.href);
          const Icon = item.icon;

          return (
            <li key={item.href} className="flex-auto">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1.5 text-caption whitespace-nowrap transition-colors duration-300 ease-out',
                  'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
                  active
                    ? 'bg-primary-soft text-primary-soft-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-4.5" aria-hidden="true" />
                <span>{t(item.key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
