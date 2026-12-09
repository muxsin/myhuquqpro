import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TopicSummary } from '@/entities/topic';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { TopicGrid, type TopicGridProps } from './topic-grid';

const { pushMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: pushMock }),
  };
});

const sampleTopics: readonly TopicSummary[] = [
  {
    id: 'konstitutsiya',
    sort: 1,
    icon: 'landmark',
    name: { uz: 'Konstitutsiyaviy huquq' },
    description: { uz: 'Asosiy qonun va davlat tuzilishi' },
    practiceCount: 40,
  },
  {
    id: 'mehnat',
    sort: 2,
    icon: 'briefcase',
    name: { uz: 'Mehnat huquqi' },
    description: { uz: 'Mehnat shartnomasi va kafolatlar' },
    practiceCount: 35,
  },
];

function renderTopicGrid(props?: TopicGridProps) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <TopicGrid {...props} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('TopicGrid', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    pushMock.mockReset();
  });

  it('renders topic cards with practiceCount, section link, details link, and starts practice attempt', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && url.endsWith('/attempts')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'att-topic-1',
              kind: 'practice',
              mode: 'practice',
              source: null,
              retryOf: null,
              topicId: 'konstitutsiya',
              timerMinutes: 15,
              status: 'active',
              serverNow: '2026-12-09T00:00:00.000Z',
              startedAt: '2026-12-09T00:00:00.000Z',
              deadlineAt: null,
              finishedAt: null,
              questionCount: 25,
              correctCount: 0,
              percent: null,
              grade: null,
              coinsAwarded: 0,
              xpAwarded: 0,
              items: [],
            }),
            { status: 201 },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ topics: sampleTopics }), { status: 200 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    renderTopicGrid({ initialTopics: sampleTopics, timerMinutes: 15 });

    expect(
      screen.getByRole('heading', { level: 2, name: uzMessages.topicGrid.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.topicGrid.allTopics })).toHaveAttribute(
      'href',
      '/testlar',
    );

    expect(screen.getByText('Konstitutsiyaviy huquq')).toBeInTheDocument();
    expect(screen.getByText('40 ta savol')).toBeInTheDocument();
    expect(screen.getByText('Mehnat huquqi')).toBeInTheDocument();
    expect(screen.getByText('35 ta savol')).toBeInTheDocument();

    const detailLinks = screen.getAllByRole('link', { name: uzMessages.topicGrid.detailsButton });
    expect(detailLinks[0]).toHaveAttribute('href', '/testlar/konstitutsiya');
    expect(detailLinks[1]).toHaveAttribute('href', '/testlar/mehnat');

    const practiceButtons = screen.getAllByRole('button', {
      name: uzMessages.topicGrid.practiceButton,
    });
    await user.click(practiceButtons[0]!);

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => init?.method === 'POST' && String(url).endsWith('/attempts'),
        ),
      ).toBe(true),
    );
    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => init?.method === 'POST' && String(url).endsWith('/attempts'),
    );
    const body = JSON.parse(String(postCall?.[1]?.body));
    expect(body).toEqual({ kind: 'practice', topicId: 'konstitutsiya', timerMinutes: 15 });
  });

  it('renders loading, error with retry, and empty states when initialTopics is omitted', async () => {
    const user = userEvent.setup();
    let failNext = true;
    const fetchMock = vi.fn().mockImplementation(() => {
      if (failNext) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'SERVER_ERROR', message: 'Failed' } }), {
            status: 500,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ topics: [] }), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderTopicGrid();

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(uzMessages.topicGrid.loadError);

    failNext = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));

    expect(await screen.findByText(uzMessages.topicGrid.emptyTitle)).toBeInTheDocument();
  });
});
