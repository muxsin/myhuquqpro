'use client';

import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, type ButtonProps } from '@/shared/ui';
import { useLogout } from '../model/use-logout';

export type LogoutButtonProps = Omit<ButtonProps, 'loading' | 'onClick' | 'children'> & {
  redirectTo?: string | undefined;
  onLoggedOut?: (() => void) | undefined;
};

export function LogoutButton({
  redirectTo,
  onLoggedOut,
  variant = 'outline',
  ...props
}: LogoutButtonProps) {
  const t = useTranslations('auth');
  const { signOut, isPending } = useLogout({ redirectTo, onSuccess: onLoggedOut });

  return (
    <Button type="button" variant={variant} loading={isPending} onClick={signOut} {...props}>
      <LogOut className="size-4.5" aria-hidden="true" />
      <span>{t('signOut')}</span>
    </Button>
  );
}
