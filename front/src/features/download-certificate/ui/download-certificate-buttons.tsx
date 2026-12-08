'use client';

import { Download, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { CertificateRenderData } from '@/entities/certificate';
import { cn } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { useDownloadCertificate } from '../model/use-download-certificate';

export type DownloadCertificateButtonsProps = Readonly<{
  certificate: CertificateRenderData;
  className?: string | undefined;
}>;

export function DownloadCertificateButtons({
  certificate,
  className,
}: DownloadCertificateButtonsProps) {
  const t = useTranslations('certificate');
  const { downloadPng, downloadPdf, downloadingFormat } = useDownloadCertificate(certificate);

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        loading={downloadingFormat === 'png'}
        disabled={downloadingFormat !== null && downloadingFormat !== 'png'}
        onClick={downloadPng}
      >
        <Download className="size-4" aria-hidden="true" />
        <span>{t('downloadPng')}</span>
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        loading={downloadingFormat === 'pdf'}
        disabled={downloadingFormat !== null && downloadingFormat !== 'pdf'}
        onClick={downloadPdf}
      >
        <FileText className="size-4" aria-hidden="true" />
        <span>{t('downloadPdf')}</span>
      </Button>
    </div>
  );
}
