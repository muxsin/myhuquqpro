import { SearchX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Button, EmptyState } from '@/shared/ui';

export default function LocaleNotFoundPage() {
  const t = useTranslations('notFoundPage');

  return (
    <section className="mx-auto max-w-reading py-8">
      <EmptyState
        titleAs="h1"
        icon={<SearchX className="size-5" aria-hidden="true" />}
        title={t('title')}
        description={t('description')}
        action={
          <Button asChild>
            <Link href={ROUTES.home}>{t('backHome')}</Link>
          </Button>
        }
      />
    </section>
  );
}
