'use client';

import { ChevronDown, LogOut, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSession } from '@/entities/session';
import { useLogout } from '@/features/logout';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui';

export function AdminUserMenu() {
  const t = useTranslations('admin');
  const tAuth = useTranslations('auth');
  const { user } = useSession();
  const { signOut, isPending } = useLogout();

  if (!user) {
    return null;
  }

  const name = user.name.trim() || user.email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="max-w-44">
          <User className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{name}</span>
          <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="max-w-52 truncate text-foreground">{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={ROUTES.home}>{t('backToSite')}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isPending} onSelect={() => signOut()}>
          <LogOut className="size-4" aria-hidden="true" />
          <span>{tAuth('signOut')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
