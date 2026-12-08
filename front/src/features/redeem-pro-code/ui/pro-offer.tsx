'use client';

import { Check, ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSession } from '@/entities/session';
import { CONTACTS, ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn } from '@/shared/lib';
import { Button, FormError, Skeleton, TextField } from '@/shared/ui';
import type { RedeemProResponse } from '../api/redeem-pro-api';
import { useRedeemProCode } from '../model/use-redeem-pro-code';

export type ProOfferProps = Readonly<{
  onRedeemed?: ((result: RedeemProResponse) => void) | undefined;
  showBenefits?: boolean | undefined;
  className?: string | undefined;
}>;

export function ProOffer({ onRedeemed, showBenefits = true, className }: ProOfferProps) {
  const t = useTranslations('pro');
  const tCommon = useTranslations('common');
  const { user, isLoading: isSessionLoading } = useSession();
  const { code, fieldError, formError, isPending, setCode, handleSubmit } = useRedeemProCode({
    onRedeemed,
  });

  const benefitItems = [
    t('benefits.exam'),
    t('benefits.course'),
    t('benefits.practice'),
    t('benefits.materials'),
  ];

  return (
    <div className={cn('space-y-4', className)}>
      {showBenefits ? (
        <div className="space-y-2">
          <p className="text-label-m text-foreground">{t('benefitsTitle')}</p>
          <ul className="space-y-2">
            {benefitItems.map((item) => (
              <li key={item} className="flex items-start gap-2 text-body2-s text-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {isSessionLoading ? (
        <div role="status" aria-busy="true" aria-label={tCommon('loading')}>
          <Skeleton className="h-24 w-full rounded-control" />
        </div>
      ) : user ? (
        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <TextField
            label={t('codeLabel')}
            helperText={t('codeHint')}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            error={fieldError}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={isPending}
          />
          <FormError message={formError} />
          <Button type="submit" variant="accent" loading={isPending} className="w-full sm:w-auto">
            {t('activateButton')}
          </Button>
        </form>
      ) : (
        <div className="space-y-2.5 rounded-control border border-border bg-secondary p-3.5">
          <p className="text-body2-m text-foreground">{t('guestTitle')}</p>
          <p className="text-body2-s text-muted-foreground">{t('guestDescription')}</p>
          <Button asChild size="sm" className="w-full sm:w-auto">
            <Link href={ROUTES.login}>{t('guestAction')}</Link>
          </Button>
        </div>
      )}

      <div className="space-y-2 rounded-control border border-border bg-secondary p-3.5">
        <p className="text-body2-s text-foreground">
          {t('contactNote', { name: CONTACTS.lawyerName })}
        </p>
        <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
          <a href={CONTACTS.telegramUrl} target="_blank" rel="noopener noreferrer">
            <span>{t('openTelegram', { handle: CONTACTS.telegramHandle })}</span>
            <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        </Button>
      </div>
    </div>
  );
}
