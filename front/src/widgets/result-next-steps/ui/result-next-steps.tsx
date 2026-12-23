'use client';

import { useTranslations } from 'next-intl';
import type { TopicBreakdownItem } from '@/entities/attempt';
import { ROUTES, WEAK_TOPIC_PERCENT } from '@/shared/config';
import { Link } from '@/shared/i18n';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui';
import { getKnownTopics, getWeakTopics } from '../model/weak-topics';
import { WeakTopicList } from './weak-topic-list';

export type ResultNextStepsProps = Readonly<{
  breakdown: readonly TopicBreakdownItem[];
}>;

export function ResultNextSteps({ breakdown }: ResultNextStepsProps) {
  const t = useTranslations('nextSteps');
  const known = getKnownTopics(breakdown);

  if (known.length === 0) {
    return null;
  }

  const weak = getWeakTopics(known);

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{t('title')}</CardTitle>
        <CardDescription>
          {t(weak.length > 0 ? 'weakLead' : 'noWeak', { percent: WEAK_TOPIC_PERCENT })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {weak.length > 0 ? (
          <WeakTopicList topics={weak} />
        ) : (
          <Button asChild variant="soft" className="w-full sm:w-auto">
            <Link href={ROUTES.exam}>{t('examLink')}</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
