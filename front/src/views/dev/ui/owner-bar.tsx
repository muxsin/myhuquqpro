import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DEV_FRAME_URL, OWNER_NAME, OWNER_SITE_URL } from '@/shared/config';

export function OwnerBar() {
  const t = useTranslations('dev');

  return (
    <header
      aria-label={t('barLabel')}
      className="flex h-12 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-border bg-card px-3 sm:px-4"
    >
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-label-m text-foreground">
          {OWNER_NAME} · {t('role')}
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <a
          href={OWNER_SITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center whitespace-nowrap rounded-control border border-border bg-card px-2 py-1 text-label-s text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring sm:px-2.5 sm:text-label-m"
        >
          {t('ownerSiteLabel')}
        </a>
        <a
          href={DEV_FRAME_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-control bg-primary-soft px-2 py-1 text-label-s font-medium text-primary-soft-foreground transition-colors hover:bg-primary-soft-hover focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring sm:gap-1.5 sm:px-2.5 sm:text-label-m"
        >
          <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t('openNewTab')}</span>
        </a>
      </div>
    </header>
  );
}
