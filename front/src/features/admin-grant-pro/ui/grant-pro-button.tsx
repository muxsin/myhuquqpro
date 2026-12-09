'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AdminUser } from '@/entities/admin-user';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  FormError,
  SegmentedControl,
  TextField,
} from '@/shared/ui';
import { PRO_DAYS_MAX, PRO_DAYS_MIN, type ProAction } from '../api/grant-pro-api';
import { useGrantPro } from '../model/use-grant-pro';

export type GrantProButtonProps = {
  user: AdminUser;
};

export function GrantProButton({ user }: GrantProButtonProps) {
  const t = useTranslations('admin.users.pro');
  const [open, setOpen] = useState(false);
  const form = useGrantPro(user, () => setOpen(false));
  const hasPro = user.proUntil !== null;

  const handleOpenChange = (next: boolean) => {
    if (form.isPending) return;
    if (!next) form.reset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t('open')}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t('close')}>
        <form onSubmit={form.submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t('title', { name: user.name })}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          <SegmentedControl<ProAction>
            aria-label={t('actionLabel')}
            value={form.action}
            onValueChange={form.setAction}
            options={[
              { value: 'grant', label: t('grant') },
              { value: 'revoke', label: t('revoke'), disabled: !hasPro },
            ]}
          />
          <TextField
            label={t('days')}
            type="number"
            inputMode="numeric"
            min={PRO_DAYS_MIN}
            max={PRO_DAYS_MAX}
            value={form.days}
            error={form.fieldError}
            helperText={t('daysHelp', { min: PRO_DAYS_MIN, max: PRO_DAYS_MAX })}
            onChange={(event) => form.setDays(event.target.value)}
          />
          <FormError message={form.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={form.isPending}
              onClick={() => handleOpenChange(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              variant={form.action === 'revoke' ? 'destructive' : 'default'}
              loading={form.isPending}
            >
              {form.action === 'revoke' ? t('submitRevoke') : t('submitGrant')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
