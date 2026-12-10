'use client';

import { Menu } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSession } from '@/entities/session';
import { LanguageSwitch } from '@/features/language-switch';
import { ROUTES } from '@/shared/config';
import { Link, usePathname } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, Logo, Skeleton } from '@/shared/ui';
import {
  isRouteActive,
  MEDIA_NAV_ITEMS,
  MORE_NAV_ITEMS,
  PRIMARY_NAV_ITEMS,
} from '../model/nav-items';
import { HeaderNavMenu } from './header-nav-menu';

const HeaderUserMenu = dynamic(
  () => import('./header-user-menu').then((mod) => mod.HeaderUserMenu),
  {
    ssr: false,
    loading: () => <Skeleton className="hidden h-8 w-20 rounded-control sm:inline-flex" />,
  },
);

const MobileNavSheet = dynamic(
  () => import('./mobile-nav-sheet').then((mod) => mod.MobileNavSheet),
  { ssr: false },
);

export function SiteHeader() {
  const t = useTranslations('nav');
  const tCommon = useTranslations('common');
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, isLoading } = useSession();

  const isMediaActive = MEDIA_NAV_ITEMS.some((item) => isRouteActive(pathname, item.href));
  const isMoreActive = MORE_NAV_ITEMS.some((item) => isRouteActive(pathname, item.href));

  return (
    <header className="mx-auto w-full max-w-content px-4 pt-3 md:px-6 md:pt-4 lg:px-8">
      <div className="flex h-16 items-center justify-between gap-3 rounded-card border border-border bg-card px-4 md:px-5">
        <div className="flex min-w-0 items-center gap-4">
          <Logo href={ROUTES.home} />

          <nav aria-label={t('mainLabel')} className="hidden items-center gap-1 lg:flex">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'rounded-pill px-2.5 py-1.5 text-body2-m whitespace-nowrap transition-colors duration-300 ease-out xl:px-3',
                    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
                    active
                      ? 'bg-primary-soft text-primary-soft-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )}
                >
                  {t(item.key)}
                </Link>
              );
            })}

            <HeaderNavMenu label={t('media')} items={MEDIA_NAV_ITEMS} isActive={isMediaActive} />
            <HeaderNavMenu label={t('more')} items={MORE_NAV_ITEMS} isActive={isMoreActive} />
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitch size="sm" className="hidden sm:inline-flex" />

          {isLoading ? (
            <div role="status" aria-label={tCommon('loading')} className="hidden sm:inline-flex">
              <Skeleton className="h-8 w-20 rounded-control" />
            </div>
          ) : user ? (
            <HeaderUserMenu user={user} />
          ) : (
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href={ROUTES.login}>{t('signIn')}</Link>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 lg:hidden"
            aria-label={t('openMenu')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="size-4.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {menuOpen ? (
        <MobileNavSheet
          open={menuOpen}
          onOpenChange={setMenuOpen}
          pathname={pathname}
          user={user}
          isLoading={isLoading}
        />
      ) : null}
    </header>
  );
}
