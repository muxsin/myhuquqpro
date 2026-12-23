'use client';

import { ChevronDown, LogOut, User } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { SessionUser } from '@/entities/session';
import { CoinBalance, isPro, ProBadge, RankBadge } from '@/entities/user';
import { useLogout } from '@/features/logout';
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
} from '@/shared/ui';

export type HeaderUserMenuProps = Readonly<{
  user: SessionUser;
}>;

export function HeaderUserMenu({ user }: HeaderUserMenuProps) {
  const t = useTranslations('nav');
  const tAuth = useTranslations('auth');
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();
  const hasPro = isPro(user);
  const { signOut, isPending: isLogoutPending } = useLogout();

  const trimmedName = user.name.trim();
  const displayName = trimmedName || user.email || t('profile');
  const firstName = trimmedName ? (trimmedName.split(/\s+/)[0] ?? displayName) : displayName;

  return (
    <>
      <CoinBalance
        coins={user.coins}
        size="sm"
        variant="soft"
        className="hidden md:inline-flex lg:hidden xl:inline-flex"
      />
      <RankBadge
        icon={user.rank.icon}
        label={user.rank.label}
        size="sm"
        variant="neutral"
        className="hidden 2xl:inline-flex"
      />
      <Link
        href={ROUTES.pro}
        className="hidden rounded-pill focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring sm:inline-flex lg:hidden xl:inline-flex"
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
              className={cn(item === locale && 'bg-primary-soft text-primary-soft-foreground')}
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
  );
}
