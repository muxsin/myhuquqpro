'use client';

import { useLocale, useTranslations } from 'next-intl';
import { cn, formatShortDate, pickI18nText } from '@/shared/lib';
import { Badge, Card, CardContent, CardHeader, DetailList, Separator } from '@/shared/ui';
import type { CertificateRenderData } from '../model/schemas';

export type CertificateSheetProps = Readonly<{
  certificate: CertificateRenderData;
  className?: string | undefined;
}>;

export function CertificateSheet({ certificate, className }: CertificateSheetProps) {
  const locale = useLocale();
  const t = useTranslations('certificate');

  const topicTitle = pickI18nText(certificate.topicName, locale);
  const issuedDate = formatShortDate(certificate.issuedAt) || certificate.issuedAt;
  const verifyPath = `myhuquqpro.uz/sertifikat/${certificate.publicCode}`;

  return (
    <Card className={cn('overflow-hidden border-border bg-card', className)}>
      <div className="h-2 w-full bg-primary" aria-hidden="true" />
      <CardHeader className="space-y-4 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-subtitle-m text-primary">
              MyHuquq<span className="text-accent">Pro</span>
            </p>
            <p className="text-body2-s text-muted-foreground">{t('sheetSubtitle')}</p>
          </div>
          <Badge variant="accent" className="tabular-nums">
            {certificate.percent}% · {certificate.grade}
          </Badge>
        </div>

        <Separator />

        <div className="space-y-2 pt-1">
          <h1 className="text-h2 text-foreground">{t('sheetTitle')}</h1>
          <p className="text-label-m text-muted-foreground">{t('holderLabel')}</p>
          <p className="text-h3 text-foreground [overflow-wrap:anywhere]">
            {certificate.holderName}
          </p>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-0">
        <div className="rounded-xl border border-border bg-primary-soft/50 p-4">
          <p className="text-label-m text-muted-foreground">{t('topicLabel')}</p>
          <p className="mt-1 text-subtitle-m text-primary">{topicTitle}</p>
        </div>

        <DetailList
          columns={2}
          divided={false}
          items={[
            {
              id: 'score',
              label: t('scoreLabel'),
              value: `${certificate.percent}% (${certificate.grade})`,
            },
            {
              id: 'date',
              label: t('issuedAtLabel'),
              value: issuedDate,
            },
            {
              id: 'code',
              label: t('codeLabel'),
              value: certificate.publicCode,
            },
            {
              id: 'verify',
              label: t('verifyUrlLabel'),
              value: verifyPath,
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}
