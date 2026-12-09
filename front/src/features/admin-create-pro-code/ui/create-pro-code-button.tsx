'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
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
  TextAreaField,
  TextField,
} from '@/shared/ui';
import {
  PRO_CODE_DAYS_MAX,
  PRO_CODE_NOTE_MAX,
  PRO_CODE_USES_MAX,
} from '../api/create-pro-code-api';
import { useCreateProCode } from '../model/use-create-pro-code';
import { CreatedCodePanel } from './created-code-panel';

export function CreateProCodeButton() {
  const t = useTranslations('admin.proCodes.create');
  const [open, setOpen] = useState(false);
  const form = useCreateProCode();

  const handleOpenChange = (next: boolean) => {
    if (form.isPending) return;
    if (!next) form.reset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4.5" aria-hidden="true" />
          <span>{t('open')}</span>
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t('close')}>
        {form.created ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{t('doneTitle')}</DialogTitle>
              <DialogDescription>
                {t('doneDescription', {
                  days: form.created.durationDays,
                  uses: form.created.maxUses,
                })}
              </DialogDescription>
            </DialogHeader>
            <CreatedCodePanel code={form.created.code} />
            <DialogFooter>
              <Button type="button" onClick={() => handleOpenChange(false)}>
                {t('done')}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={form.submit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{t('title')}</DialogTitle>
              <DialogDescription>{t('description')}</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                label={t('days')}
                type="number"
                inputMode="numeric"
                min={1}
                max={PRO_CODE_DAYS_MAX}
                value={form.draft.durationDays}
                error={form.fieldErrors.durationDays}
                onChange={(event) => form.setField('durationDays', event.target.value)}
              />
              <TextField
                label={t('uses')}
                type="number"
                inputMode="numeric"
                min={1}
                max={PRO_CODE_USES_MAX}
                value={form.draft.maxUses}
                error={form.fieldErrors.maxUses}
                onChange={(event) => form.setField('maxUses', event.target.value)}
              />
            </div>
            <TextField
              label={t('expires')}
              type="date"
              value={form.draft.expiresOn}
              error={form.fieldErrors.expiresOn}
              helperText={t('expiresHelp')}
              onChange={(event) => form.setField('expiresOn', event.target.value)}
            />
            <TextAreaField
              label={t('note')}
              rows={3}
              maxLength={PRO_CODE_NOTE_MAX}
              value={form.draft.note}
              error={form.fieldErrors.note}
              onChange={(event) => form.setField('note', event.target.value)}
            />
            <FormError message={form.formError} />
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={form.isPending}
                onClick={() => handleOpenChange(false)}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" loading={form.isPending}>
                {t('submit')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
