import { useTranslations } from 'next-intl';
import { EmptyState } from '@/shared/ui';

export function AdminUsersView() {
  const t = useTranslations('admin.users');

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-h2 text-foreground">{t('title')}</h1>
      <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
    </section>
  );
}
