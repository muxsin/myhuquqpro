'use client';

import { Award } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMyCertificates } from '@/entities/certificate';
import { DownloadCertificateButtons } from '@/features/download-certificate';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/ui';

export type CertificateBannerProps = Readonly<{
  code: string;
}>;

export function CertificateBanner({ code }: CertificateBannerProps) {
  const t = useTranslations('testsViews.result');
  const { items } = useMyCertificates({ enabled: true });
  const certificate = items.find((item) => item.publicCode === code);

  return (
    <Card className="border-accent/40 bg-accent-soft/40">
      <CardHeader className="space-y-2 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="size-5 text-accent" aria-hidden="true" />
            <CardTitle>{t('certificateIssuedTitle')}</CardTitle>
          </div>
          <Badge variant="accent" className="tabular-nums">
            {code}
          </Badge>
        </div>
        <CardDescription className="text-foreground">
          {t('certificateIssuedDescription')}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2 pt-0">
        <Button asChild size="sm">
          <Link href={ROUTES.certificate(code)}>{t('viewCertificate')}</Link>
        </Button>
        {certificate ? <DownloadCertificateButtons certificate={certificate} /> : null}
      </CardContent>
    </Card>
  );
}
