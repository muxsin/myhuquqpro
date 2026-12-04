'use client';

import { useTranslations } from 'next-intl';
import type { NotebookTab } from '@/entities/attempt';
import { RequireAuth } from '@/entities/session';
import { usePathname, useRouter } from '@/shared/i18n';
import { NotebookList } from '@/widgets/notebook-list';

export type NotebookViewProps = Readonly<{
  initialTab?: NotebookTab | undefined;
}>;

export function NotebookView({ initialTab = 'wrong' }: NotebookViewProps) {
  const t = useTranslations('testsViews.notebook');
  const router = useRouter();
  const pathname = usePathname();

  const handleTabChange = (nextTab: NotebookTab) => {
    router.replace(`${pathname}?tab=${nextTab}`);
  };

  return (
    <RequireAuth>
      <section className="mx-auto w-full max-w-3xl space-y-6">
        <h1 className="text-h2 text-foreground">{t('title')}</h1>
        <NotebookList initialTab={initialTab} onTabChange={handleTabChange} />
      </section>
    </RequireAuth>
  );
}
