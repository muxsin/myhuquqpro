'use client';

import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CertificateSheet, type PublicCertificate } from '@/entities/certificate';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Badge, Button, EmptyState, ErrorState } from '@/shared/ui';

export type CertificateVerifyResult =
  | { status: 'valid'; certificate: PublicCertificate }
  | { status: 'not_found'; code: string }
  | { status: 'invalid_code'; code: string }
  | { status: 'rate_limited'; code: string }
  | { status: 'error'; code: string };

export type CertificateVerifyViewProps = Readonly<{
  result: CertificateVerifyResult;
}>;

export function CertificateVerifyView({ result }: CertificateVerifyViewProps) {
  const t = useTranslations('certificateViews.verify');

  const courseAction = (
    <Button asChild variant="outline">
      <Link href={ROUTES.course}>{t('goToCourse')}</Link>
    </Button>
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href={ROUTES.course}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t('goToCourse')}</span>
        </Link>
      </Button>

      {result.status === 'valid' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="success">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              <span>{t('verifiedBadge')}</span>
            </Badge>
          </div>
          <CertificateSheet certificate={result.certificate} />
        </div>
      ) : result.status === 'not_found' ? (
        <EmptyState
          titleAs="h1"
          title={t('notFoundTitle')}
          description={t('notFoundDescription', { code: result.code })}
          action={courseAction}
        />
      ) : result.status === 'invalid_code' ? (
        <ErrorState
          titleAs="h1"
          title={t('invalidCodeTitle')}
          description={t('invalidCodeDescription')}
        />
      ) : result.status === 'rate_limited' ? (
        <ErrorState
          titleAs="h1"
          title={t('rateLimitedTitle')}
          description={t('rateLimitedDescription')}
        />
      ) : (
        <ErrorState titleAs="h1" title={t('loadError')} description={t('loadErrorDescription')} />
      )}
    </div>
  );
}
