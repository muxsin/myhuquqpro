'use client';

import { Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { NotebookTab } from '@/entities/attempt';
import { ClearNotebookButton } from '@/features/clear-notebook';
import { StartAttemptForm } from '@/features/start-attempt';
import { cn, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/shared/ui';
import { useNotebook } from '../model/use-notebook';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export type NotebookListProps = Readonly<{
  initialTab?: NotebookTab | undefined;
  onTabChange?: ((tab: NotebookTab) => void) | undefined;
  className?: string | undefined;
}>;

export function NotebookList({ initialTab = 'wrong', onTabChange, className }: NotebookListProps) {
  const locale = useLocale();
  const t = useTranslations('practice');
  const tCommon = useTranslations('common');

  const {
    tab,
    setTab,
    items,
    counts,
    isLoading,
    isError,
    refetch,
    removeItem,
    removingQuestionId,
  } = useNotebook(initialTab);

  const handleTabChange = (value: string) => {
    if (value === 'wrong' || value === 'saved') {
      setTab(value);
      onTabChange?.(value);
    }
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="space-y-3" aria-busy="true" aria-label={tCommon('loading')}>
          {Array.from({ length: 3 }, (_, idx) => (
            <Skeleton key={idx} className="h-32 w-full rounded-card" />
          ))}
        </div>
      );
    }

    if (isError) {
      return (
        <ErrorState
          title={t('errors.actionFailed')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      );
    }

    if (items.length === 0) {
      return (
        <EmptyState
          title={tab === 'wrong' ? t('notebookWrongEmpty') : t('notebookSavedEmpty')}
          description={t('notebookEmptyHint')}
        />
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StartAttemptForm
            kind="notebook"
            source={tab}
            showTimerSelect={false}
            buttonLabel={t('notebookPractice')}
          />
          <ClearNotebookButton tab={tab} />
        </div>

        <div className="space-y-3">
          {items.map((item) => {
            const topicLabel = item.topicName ? pickI18nText(item.topicName, locale) : null;
            const correctOption =
              item.correctIndex !== null && item.options?.[item.correctIndex]
                ? `${OPTION_LETTERS[item.correctIndex] ?? String(item.correctIndex + 1)}. ${pickI18nText(item.options[item.correctIndex]!, locale)}`
                : item.displayAnswer
                  ? pickI18nText(item.displayAnswer, locale)
                  : null;
            const explanation = item.explanation ? pickI18nText(item.explanation, locale) : null;

            return (
              <Card key={item.questionId}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                  <div className="min-w-0 space-y-1.5">
                    {topicLabel ? (
                      <Badge variant="info" size="sm">
                        {topicLabel}
                      </Badge>
                    ) : null}
                    <CardTitle className="text-body-l leading-snug">
                      {pickI18nText(item.text, locale)}
                    </CardTitle>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t('notebookRemove')}
                    loading={removingQuestionId === item.questionId}
                    onClick={() => removeItem(item.questionId)}
                    className="shrink-0"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span className="hidden sm:inline">{t('notebookRemove')}</span>
                  </Button>
                </CardHeader>
                {correctOption || explanation ? (
                  <CardContent className="space-y-2 text-body2-s">
                    {correctOption ? (
                      <p className="text-success-soft-foreground">
                        <span className="font-medium">{t('correctAnswer')}: </span>
                        <span>{correctOption}</span>
                      </p>
                    ) : null}
                    {explanation ? (
                      <p className="rounded-control border border-border bg-secondary px-3 py-2 text-foreground">
                        {explanation}
                      </p>
                    ) : null}
                  </CardContent>
                ) : null}
              </Card>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <Tabs value={tab} onValueChange={handleTabChange} className={cn('w-full', className)}>
      <TabsList>
        <TabsTrigger value="wrong">{t('notebookWrongTab', { count: counts.wrong })}</TabsTrigger>
        <TabsTrigger value="saved">{t('notebookSavedTab', { count: counts.saved })}</TabsTrigger>
      </TabsList>
      <TabsContent value="wrong">{tab === 'wrong' ? renderContent() : null}</TabsContent>
      <TabsContent value="saved">{tab === 'saved' ? renderContent() : null}</TabsContent>
    </Tabs>
  );
}
