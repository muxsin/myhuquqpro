'use client';

import { ChevronDown, Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LanguageSwitch } from '@/features/language-switch';
import { ROUTES } from '@/shared/config';
import { Link, usePathname } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Logo,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui';

type NavItem = {
  key:
    | 'tests'
    | 'course'
    | 'duel'
    | 'articles'
    | 'media'
    | 'cheatsheet'
    | 'legalEnglish'
    | 'consulting'
    | 'shop';
  href: string;
};

const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { key: 'tests', href: ROUTES.tests },
  { key: 'course', href: ROUTES.course },
  { key: 'duel', href: ROUTES.duel },
  { key: 'articles', href: ROUTES.articles },
  { key: 'media', href: ROUTES.media },
];

const MORE_NAV_ITEMS: readonly NavItem[] = [
  { key: 'cheatsheet', href: ROUTES.cheatsheet },
  { key: 'legalEnglish', href: ROUTES.legalEnglish },
  { key: 'consulting', href: ROUTES.consulting },
  { key: 'shop', href: ROUTES.shop },
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const t = useTranslations('nav');
  const tCommon = useTranslations('common');
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isMoreActive = MORE_NAV_ITEMS.some((item) => isRouteActive(pathname, item.href));

  return (
    <header className="mx-auto w-full max-w-content px-4 pt-3 md:px-6 md:pt-4 lg:px-8">
      <div className="flex h-16 items-center justify-between gap-3 rounded-card border border-border bg-card px-4 md:px-5">
        <div className="flex items-center gap-4 lg:gap-6">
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
                    'rounded-pill px-3 py-1.5 text-body2-m whitespace-nowrap transition-colors duration-300 ease-out',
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

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1 rounded-pill px-3 py-1.5 text-body2-m whitespace-nowrap transition-colors duration-300 ease-out',
                    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
                    isMoreActive
                      ? 'bg-primary-soft text-primary-soft-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )}
                >
                  <span>{t('more')}</span>
                  <ChevronDown className="size-4" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {MORE_NAV_ITEMS.map((item) => (
                  <DropdownMenuItem key={item.href} asChild>
                    <Link href={item.href}>{t(item.key)}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitch size="sm" className="hidden sm:inline-flex" />

          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href={ROUTES.login}>{t('signIn')}</Link>
          </Button>

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon-sm"
                className="lg:hidden"
                aria-label={t('openMenu')}
              >
                <Menu className="size-4.5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" closeLabel={tCommon('close')}>
              <SheetHeader>
                <SheetTitle>{tCommon('appName')}</SheetTitle>
              </SheetHeader>

              <div className="flex flex-col gap-1">
                {[...PRIMARY_NAV_ITEMS, ...MORE_NAV_ITEMS].map((item) => {
                  const active = isRouteActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'rounded-control px-3 py-2.5 text-body2-m transition-colors duration-300 ease-out',
                        'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
                        active
                          ? 'bg-primary-soft text-primary-soft-foreground'
                          : 'text-foreground hover:bg-secondary',
                      )}
                    >
                      {t(item.key)}
                    </Link>
                  );
                })}
              </div>

              <Separator />

              <div className="flex flex-col gap-3">
                <LanguageSwitch size="default" />
                <Button asChild className="w-full" onClick={() => setMenuOpen(false)}>
                  <Link href={ROUTES.login}>{t('signIn')}</Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
