'use client';

import { Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, type ChangeEvent } from 'react';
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
} from '@/shared/ui';
import { useImportQuestions } from '../model/use-import-questions';
import { ImportSummary } from './import-summary';

export function ImportQuestionsButton() {
  const t = useTranslations('admin.questions.import');
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const flow = useImportQuestions(() => setOpen(false));
  const busy = flow.isChecking || flow.isApplying;

  const handleOpenChange = (next: boolean) => {
    if (busy) return;
    if (!next) flow.reset();
    setOpen(next);
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void flow.pickFile(file);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="size-4.5" aria-hidden="true" />
          <span>{t('open')}</span>
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t('close')}>
        <div className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            aria-label={t('fileLabel')}
            className="sr-only"
            tabIndex={-1}
            onChange={handleFile}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="soft"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {flow.fileName ? t('chooseOther') : t('choose')}
            </Button>
            <span className="text-body2-s text-muted-foreground">
              {flow.fileName ?? t('noFile')}
            </span>
          </div>
          {flow.isChecking ? (
            <p role="status" className="text-body2-m text-muted-foreground">
              {t('checking')}
            </p>
          ) : null}
          {flow.result ? <ImportSummary result={flow.result} /> : null}
          <FormError message={flow.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => handleOpenChange(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              loading={flow.isApplying}
              disabled={!flow.canConfirm || busy}
              onClick={() => void flow.confirm()}
            >
              {t('confirm')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
