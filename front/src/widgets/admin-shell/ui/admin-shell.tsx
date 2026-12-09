'use client';

import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import {
  Button,
  Logo,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui';
import { AdminSidebarNav } from './admin-sidebar-nav';
import { AdminUserMenu } from './admin-user-menu';

export type AdminShellProps = {
  children: ReactNode;
  toolbar?: ReactNode | undefined;
};

export function AdminShell({ children, toolbar }: AdminShellProps) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex items-start gap-4 lg:gap-6">
      <aside className="sticky top-4 hidden w-67.5 shrink-0 flex-col gap-4 rounded-card border border-border bg-card p-4 lg:flex">
        <Link
          href={ROUTES.adminUsers}
          className="rounded-control px-3 text-subtitle-m text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {t('metaTitle')}
        </Link>
        <AdminSidebarNav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="flex h-16 items-center justify-between gap-3 rounded-card border border-border bg-card px-4 md:px-5">
          <div className="flex items-center gap-3">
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
              <SheetContent side="left" closeLabel={tCommon('close')}>
                <SheetHeader>
                  <SheetTitle>{t('metaTitle')}</SheetTitle>
                  <SheetDescription className="sr-only">{t('navLabel')}</SheetDescription>
                </SheetHeader>
                <div className="overflow-y-auto">
                  <AdminSidebarNav onNavigate={() => setMenuOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>
            <Logo href={ROUTES.home} className="lg:hidden" />
          </div>
          <AdminUserMenu />
        </header>

        {toolbar ? (
          <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-card p-3">
            {toolbar}
          </div>
        ) : null}

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
