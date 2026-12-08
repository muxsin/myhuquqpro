'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import type { CertificateRenderData } from '@/entities/certificate';
import { exportCertificatePdf, exportCertificatePng } from '../lib/certificate-export';

export type CertificateExportFormat = 'png' | 'pdf';

export function useDownloadCertificate(certificate: CertificateRenderData) {
  const locale = useLocale();
  const t = useTranslations('certificate');
  const [downloadingFormat, setDownloadingFormat] = useState<CertificateExportFormat | null>(null);

  const svgOptions = {
    locale,
    labels: {
      title: t('sheetTitle'),
      subtitle: t('sheetSubtitle'),
      holderLabel: t('holderLabel'),
      topicLabel: t('topicLabel'),
      scoreLabel: t('scoreLabel'),
      dateLabel: t('issuedAtLabel'),
      codeLabel: t('codeLabel'),
      verifyLabel: t('verifyShortLabel'),
    },
  };

  const download = async (format: CertificateExportFormat) => {
    if (downloadingFormat !== null) {
      return;
    }
    setDownloadingFormat(format);
    try {
      if (format === 'png') {
        await exportCertificatePng(certificate, svgOptions);
      } else {
        await exportCertificatePdf(certificate, svgOptions);
      }
    } catch {
      toast.error(t('downloadError'));
    } finally {
      setDownloadingFormat(null);
    }
  };

  return {
    downloadPng: () => void download('png'),
    downloadPdf: () => void download('pdf'),
    downloadingFormat,
  };
}
