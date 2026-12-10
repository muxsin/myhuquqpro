import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { topicKeys, type TopicSummary } from '@/entities/topic';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { TopicDetailView } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const sampleTopic: TopicSummary = {
  id: 'constitution',
  sort: 1,
  icon: 'scroll-text',
  name: { uz: 'Konstitutsiyaviy huquq' },
  description: { uz: 'Asosiy qonun asoslari' },
  practiceCount: 45,
};

describe('views/topic', () => {
  it('renders topic details and practice StartAttemptForm', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(topicKeys.list(), { topics: [sampleTopic] });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <TopicDetailView topicId="constitution" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Konstitutsiyaviy huquq' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Asosiy qonun asoslari')).toBeInTheDocument();
    expect(screen.getByText('45 ta savol')).toBeInTheDocument();
    expect(screen.getByLabelText(uzMessages.practice.timerLabel)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: uzMessages.practice.startButton }),
    ).toBeInTheDocument();
  });

  it('renders topic details immediately when initialTopics are provided', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <TopicDetailView topicId="constitution" initialTopics={[sampleTopic]} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Konstitutsiyaviy huquq' }),
    ).toBeInTheDocument();
  });

  it('renders not-found empty state when topicId does not exist', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(topicKeys.list(), { topics: [sampleTopic] });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <TopicDetailView topicId="missing-topic" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.testsViews.topicDetail.notFoundTitle)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.testsViews.topicDetail.backToTopics }),
    ).toHaveAttribute('href', '/testlar');
  });
});
