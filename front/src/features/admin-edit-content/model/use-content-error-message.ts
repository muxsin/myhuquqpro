'use client';

import { useTranslations } from 'next-intl';
import { getApiErrorKind } from '@/shared/api';

export function useContentErrorMessage(): (error: unknown) => string {
  const t = useTranslations('admin.content.errors');

  return (error) => {
    const kind = getApiErrorKind(error);
    if (kind === 'validation') return t('validation');
    if (kind === 'forbidden') return t('forbidden');
    if (kind === 'conflict') return t('conflict');
    if (kind === 'network') return t('network');
    if (kind === 'rateLimited') return t('rateLimited');
    return t('generic');
  };
}
