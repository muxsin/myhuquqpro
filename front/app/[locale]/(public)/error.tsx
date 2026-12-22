'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { ErrorState } from '@/shared/ui';

type LocaleErrorPageProps = Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>;

export default function LocaleErrorPage({ error, reset }: LocaleErrorPageProps) {
  const t = useTranslations('errorPage');

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="mx-auto max-w-reading py-8">
      <ErrorState
        titleAs="h1"
        title={t('title')}
        description={t('description')}
        retryLabel={t('retry')}
        onRetry={reset}
      />
    </section>
  );
}
