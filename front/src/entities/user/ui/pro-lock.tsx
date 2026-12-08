'use client';

import { Check, ExternalLink, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { CONTACTS } from '@/shared/config';
import { cn } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui';

export type ProLockProps = Readonly<{
  title?: string | undefined;
  reason?: string | undefined;
  offerContent?: ReactNode | undefined;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  className?: string | undefined;
}>;

export function ProLock({
  title,
  reason,
  offerContent,
  open,
  onOpenChange,
  className,
}: ProLockProps) {
  const t = useTranslations('pro');
  const tCommon = useTranslations('common');

  const benefitItems = [
    t('benefits.exam'),
    t('benefits.course'),
    t('benefits.practice'),
    t('benefits.materials'),
  ];

  return (
    <Card className={cn('w-full border-accent/30 bg-accent-soft/30', className)}>
      <CardHeader className="gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="accent">
            <Lock className="size-3.5" aria-hidden="true" />
            <span>{t('badge')}</span>
          </Badge>
        </div>
        <CardTitle>{title ?? t('lockTitle')}</CardTitle>
        <CardDescription className="text-foreground/80">
          {reason ?? t('lockReason')}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <Dialog
          {...(open !== undefined ? { open } : {})}
          {...(onOpenChange !== undefined ? { onOpenChange } : {})}
        >
          <DialogTrigger asChild>
            <Button type="button" variant="accent" className="w-full sm:w-auto">
              {t('unlockButton')}
            </Button>
          </DialogTrigger>

          <DialogContent closeLabel={tCommon('close')} className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Badge variant="accent" size="sm">
                  {t('badge')}
                </Badge>
              </div>
              <DialogTitle>{t('dialogTitle')}</DialogTitle>
              <DialogDescription>{t('dialogDescription')}</DialogDescription>
            </DialogHeader>

            {offerContent !== undefined ? (
              offerContent
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-label-m text-foreground">{t('benefitsTitle')}</p>
                  <ul className="space-y-2">
                    {benefitItems.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-body2-s text-foreground"
                      >
                        <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 rounded-control border border-border bg-secondary p-3.5">
                  <p className="text-body2-s text-foreground">
                    {t('contactNote', { name: CONTACTS.lawyerName })}
                  </p>
                  <Button asChild variant="accent" size="sm" className="w-full sm:w-auto">
                    <a href={CONTACTS.telegramUrl} target="_blank" rel="noopener noreferrer">
                      <span>{t('openTelegram', { handle: CONTACTS.telegramHandle })}</span>
                      <ExternalLink className="size-4" aria-hidden="true" />
                    </a>
                  </Button>
                </div>
              </div>
            )}

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {tCommon('close')}
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
