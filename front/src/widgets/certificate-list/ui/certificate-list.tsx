'use client';

import { Award, ExternalLink } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMyCertificates } from '@/entities/certificate';
import { DownloadCertificateButtons } from '@/features/download-certificate';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { cn, formatShortDate, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/shared/ui';

export type CertificateListProps = Readonly<{
  className?: string | undefined;
}>;

export function CertificateList({ className }: CertificateListProps) {
  const locale = useLocale();
  const t = useTranslations('certificate');
  const tCommon = useTranslations('common');

  const { items, isLoading, isError, refetch } = useMyCertificates();

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader>
        <CardTitle>{t('listTitle')}</CardTitle>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div role="status" aria-busy="true" aria-label={tCommon('loading')} className="space-y-3">
            {Array.from({ length: 2 }, (_, idx) => (
              <Skeleton key={idx} className="h-28 w-full rounded-card" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title={t('listLoadError')}
            retryLabel={tCommon('retry')}
            onRetry={() => void refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Award className="size-5" aria-hidden="true" />}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
            action={
              <Button asChild variant="outline">
                <Link href={ROUTES.course}>{t('goToCourse')}</Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const topicTitle = pickI18nText(item.topicName, locale);
              const issuedDate = formatShortDate(item.issuedAt);

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-4 rounded-xl border border-border bg-canvas/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-body-l text-foreground">{topicTitle}</p>
                      <Badge variant="accent" size="sm" className="tabular-nums">
                        {item.percent}% · {item.grade}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body2-s text-muted-foreground tabular-nums">
                      <span>{item.holderName}</span>
                      <span>{item.publicCode}</span>
                      {issuedDate ? <span>{issuedDate}</span> : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <DownloadCertificateButtons certificate={item} />
                    <Button asChild variant="ghost" size="sm">
                      <Link href={ROUTES.certificate(item.publicCode)}>
                        <span>{t('verifyLink')}</span>
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
