import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/shared/i18n';
import { AdminConsultingView } from '@/views/admin-consulting';

type AdminConsultingViewPageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

export default async function AdminConsultingViewPage({ params }: AdminConsultingViewPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <AdminConsultingView />;
}
