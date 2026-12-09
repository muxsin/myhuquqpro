'use client';

import { ChevronDown, LogOut, Menu, User } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSession } from '@/entities/session';
import { CoinBalance, isPro, ProBadge, RankBadge } from '@/entities/user';
import { LanguageSwitch } from '@/features/language-switch';
import { LogoutButton, useLogout } from '@/features/logout';
import { ROUTES } from '@/shared/config';
import { Link, LOCALES, usePathname, useRouter, type AppLocale } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Logo,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
} from '@/shared/ui';

type NavItem = {
  key:
    | 'tests'
    | 'course'
    | 'duel'
    | 'articles'
    | 'videos'
    | 'audio'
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
];

const MEDIA_NAV_ITEMS: readonly NavItem[] = [
  { key: 'videos', href: ROUTES.videos },
  { key: 'audio', href: ROUTES.audio },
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
  const tAuth = useTranslations('auth');
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, isLoading } = useSession();
  const hasPro = isPro(user);
  const { signOut, isPending: isLogoutPending } = useLogout();

  const isMediaActive = MEDIA_NAV_ITEMS.some((item) => isRouteActive(pathname, item.href));
  const isMoreActive = MORE_NAV_ITEMS.some((item) => isRouteActive(pathname, item.href));
  const trimmedName = user ? user.name.trim() : '';
  const displayName = user ? trimmedName || user.email || t('profile') : '';
  const firstName = user
    ? trimmedName
      ? (trimmedName.split(/\s+/)[0] ?? displayName)
      : displayName
    : null;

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

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1 rounded-pill px-2.5 py-1.5 text-body2-m whitespace-nowrap transition-colors duration-300 ease-out xl:px-3',
                    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
                    isMediaActive
                      ? 'bg-primary-soft text-primary-soft-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )}
                >
                  <span>{t('media')}</span>
                  <ChevronDown className="size-4" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {MEDIA_NAV_ITEMS.map((item) => (
                  <DropdownMenuItem key={item.href} asChild>
                    <Link href={item.href}>{t(item.key)}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1 rounded-pill px-2.5 py-1.5 text-body2-m whitespace-nowrap transition-colors duration-300 ease-out xl:px-3',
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

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitch size="sm" className="hidden sm:inline-flex" />

          {isLoading ? (
            <div role="status" aria-label={tCommon('loading')} className="hidden sm:inline-flex">
              <Skeleton className="h-8 w-20 rounded-control" />
            </div>
          ) : user ? (
            <>
              <CoinBalance
                coins={user.coins}
                size="sm"
                variant="soft"
                className="hidden md:inline-flex"
              />
              <RankBadge
                icon={user.rank.icon}
                label={user.rank.label}
                size="sm"
                variant="neutral"
                className="hidden xl:inline-flex"
              />
              <Link
                href={ROUTES.pro}
                className="hidden rounded-pill focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring sm:inline-flex"
              >
                <ProBadge active={hasPro} size="sm" />
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden max-w-36 sm:inline-flex xl:max-w-44"
                  >
                    <User className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{firstName}</span>
                    <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="max-w-52 space-y-1.5">
                    <p className="truncate text-foreground">{displayName}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CoinBalance coins={user.coins} size="sm" variant="soft" />
                      <RankBadge
                        icon={user.rank.icon}
                        label={user.rank.label}
                        size="sm"
                        variant="neutral"
                      />
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href={ROUTES.profile}>{t('profile')}</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={ROUTES.profileResults}>{t('results')}</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={ROUTES.pro}>{t('pro')}</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>{t('selectLanguage')}</DropdownMenuLabel>
                  {LOCALES.map((item) => (
                    <DropdownMenuItem
                      key={item}
                      onSelect={() => router.replace(pathname, { locale: item })}
                      className={cn(
                        item === locale && 'bg-primary-soft text-primary-soft-foreground',
                      )}
                    >
                      {t(`locales.${item}`)}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={isLogoutPending} onSelect={() => signOut()}>
                    <LogOut className="size-4" aria-hidden="true" />
                    <span>{tAuth('signOut')}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href={ROUTES.login}>{t('signIn')}</Link>
            </Button>
          )}

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="size-11 lg:hidden"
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
                {[...PRIMARY_NAV_ITEMS, ...MEDIA_NAV_ITEMS, ...MORE_NAV_ITEMS].map((item) => {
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
                {isLoading ? (
                  <Skeleton className="h-10 w-full rounded-control" />
                ) : user ? (
                  <div className="flex flex-col gap-2">
                    <p className="truncate px-1 text-body2-m text-foreground">{displayName}</p>
                    <div className="flex flex-wrap items-center gap-1.5 px-1">
                      <CoinBalance coins={user.coins} size="sm" variant="soft" />
                      <RankBadge
                        icon={user.rank.icon}
                        label={user.rank.label}
                        size="sm"
                        variant="neutral"
                      />
                      <Link
                        href={ROUTES.pro}
                        onClick={() => setMenuOpen(false)}
                        className="rounded-pill focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                      >
                        <ProBadge active={hasPro} size="sm" />
                      </Link>
                    </div>
                    <Link
                      href={ROUTES.profile}
                      onClick={() => setMenuOpen(false)}
                      className="rounded-control px-3 py-2 text-body2-m text-foreground transition-colors duration-300 ease-out hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      {t('profile')}
                    </Link>
                    <Link
                      href={ROUTES.profileResults}
                      onClick={() => setMenuOpen(false)}
                      className="rounded-control px-3 py-2 text-body2-m text-foreground transition-colors duration-300 ease-out hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      {t('results')}
                    </Link>
                    <Link
                      href={ROUTES.pro}
                      onClick={() => setMenuOpen(false)}
                      className="rounded-control px-3 py-2 text-body2-m text-foreground transition-colors duration-300 ease-out hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      {t('pro')}
                    </Link>
                    <LogoutButton className="w-full" onLoggedOut={() => setMenuOpen(false)} />
                  </div>
                ) : (
                  <Button asChild className="w-full" onClick={() => setMenuOpen(false)}>
                    <Link href={ROUTES.login}>{t('signIn')}</Link>
                  </Button>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
