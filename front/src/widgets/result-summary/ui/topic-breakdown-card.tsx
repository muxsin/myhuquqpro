'use client';

import type { TopicBreakdownItem } from '@/entities/attempt';
import { Card, CardContent } from '@/shared/ui';
import { TopicBreakdown } from './topic-breakdown';

export type TopicBreakdownCardProps = Readonly<{
  items: readonly TopicBreakdownItem[];
}>;

export function TopicBreakdownCard({ items }: TopicBreakdownCardProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <TopicBreakdown items={items} headingAs="h2" />
      </CardContent>
    </Card>
  );
}
