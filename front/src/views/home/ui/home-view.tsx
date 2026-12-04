import { useTranslations } from 'next-intl';
import { ROUTES } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Button, Card, CardContent, CardHeader } from '@/shared/ui';

export function HomeView() {
  const t = useTranslations('home');

  return (
    <section className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <h1 className="text-h1 text-foreground">{t('title')}</h1>
          <p className="max-w-reading text-body-s text-muted-foreground">{t('subtitle')}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link href={ROUTES.tests}>{t('startTest')}</Link>
          </Button>
          <Button asChild variant="soft" size="lg">
            <Link href={ROUTES.course}>{t('openCourse')}</Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}
