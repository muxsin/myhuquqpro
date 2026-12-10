'use client';

import { useTranslations } from 'next-intl';
import type { SessionUser } from '@/entities/session';
import { CoinBalance, isPro, ProBadge, RankBadge } from '@/entities/user';
import { LanguageSwitch } from '@/features/language-switch';
import { LogoutButton } from '@/features/logout';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import {
  Button,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Skeleton,
} from '@/shared/ui';
import {
  isRouteActive,
  MEDIA_NAV_ITEMS,
  MORE_NAV_ITEMS,
  PRIMARY_NAV_ITEMS,
} from '../model/nav-items';

export type MobileNavSheetProps = Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pathname: string;
  user: SessionUser | null;
  isLoading: boolean;
}>;

export function MobileNavSheet({
  open,
  onOpenChange,
  pathname,
  user,
  isLoading,
}: MobileNavSheetProps) {
  const t = useTranslations('nav');
  const tCommon = useTranslations('common');
  const hasPro = isPro(user);
  const trimmedName = user ? user.name.trim() : '';
  const displayName = user ? trimmedName || user.email || t('profile') : '';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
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
                onClick={() => onOpenChange(false)}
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
                  onClick={() => onOpenChange(false)}
                  className="rounded-pill focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                >
                  <ProBadge active={hasPro} size="sm" />
                </Link>
              </div>
              <Link
                href={ROUTES.profile}
                onClick={() => onOpenChange(false)}
                className="rounded-control px-3 py-2 text-body2-m text-foreground transition-colors duration-300 ease-out hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {t('profile')}
              </Link>
              <Link
                href={ROUTES.profileResults}
                onClick={() => onOpenChange(false)}
                className="rounded-control px-3 py-2 text-body2-m text-foreground transition-colors duration-300 ease-out hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {t('results')}
              </Link>
              <Link
                href={ROUTES.pro}
                onClick={() => onOpenChange(false)}
                className="rounded-control px-3 py-2 text-body2-m text-foreground transition-colors duration-300 ease-out hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {t('pro')}
              </Link>
              <LogoutButton className="w-full" onLoggedOut={() => onOpenChange(false)} />
            </div>
          ) : (
            <Button asChild className="w-full" onClick={() => onOpenChange(false)}>
              <Link href={ROUTES.login}>{t('signIn')}</Link>
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
