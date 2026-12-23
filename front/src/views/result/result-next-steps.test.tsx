import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptKind, type AttemptView } from '@/entities/attempt';
import { shopKeys } from '@/entities/shop-item';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ResultView } from './index';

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

function renderResult(kind: AttemptKind) {
  const attempt: AttemptView = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    kind,
    mode: 'practice',
    source: null,
    retryOf: null,
    topicId: null,
    timerMinutes: 30,
    status: 'finished',
    serverNow: '2026-12-04T12:20:00.000Z',
    startedAt: '2026-12-04T12:00:00.000Z',
    deadlineAt: null,
    finishedAt: '2026-12-04T12:20:00.000Z',
    questionCount: 25,
    correctCount: 0,
    percent: 0,
    grade: 'not_ready',
    coinsAwarded: 0,
    xpAwarded: 0,
    items: [],
    topicBreakdown: [
      {
        topicId: 'mehnat',
        topicName: { uz: 'Mehnat huquqi' },
        correctCount: 0,
        totalCount: 2,
        percent: 0,
      },
    ],
  };
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(attemptKeys.detail(attempt.id), attempt);
  client.setQueryData(shopKeys.list(), {
    items: [
      {
        id: 'sp1',
        category: 'Test bazasi',
        title: { uz: 'Testlar toʻplami' },
        description: { uz: 'Tavsif' },
        priceUzs: 49_000,
        position: 0,
      },
    ],
  });

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <ResultView attemptId={attempt.id} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/result next steps', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(['demo', 'practice', 'exam'] as const)('offers next steps after %s', (kind) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );

    renderResult(kind);

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.nextSteps.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.shopPicks.title }),
    ).toBeInTheDocument();
  });

  it('puts next steps and materials before the topic breakdown', () => {
    renderResult('demo');

    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .slice(0, 3)
        .map((heading) => heading.textContent),
    ).toEqual([
      uzMessages.nextSteps.title,
      uzMessages.shopPicks.title,
      uzMessages.practice.topicBreakdownTitle,
    ]);
  });

  it('calls the demo grade approximate', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );

    renderResult('demo');

    expect(screen.getByText(/^Taxminiy daraja:/)).toBeInTheDocument();
  });

  it.each(['notebook', 'legal_en'] as const)('offers nothing after %s', (kind) => {
    renderResult(kind);

    expect(screen.queryByText(uzMessages.nextSteps.title)).not.toBeInTheDocument();
    expect(screen.queryByText(uzMessages.shopPicks.title)).not.toBeInTheDocument();
    expect(screen.getByText(/^Baho:/)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: uzMessages.practice.topicBreakdownTitle }),
    ).toBeInTheDocument();
  });
});
