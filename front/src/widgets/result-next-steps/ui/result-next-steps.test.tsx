import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TopicBreakdownItem } from '@/entities/attempt';
import { ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ResultNextSteps } from '../index';

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: pushMock }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const topic = (id: string | null, percent: number): TopicBreakdownItem => ({
  topicId: id,
  topicName: id ? { uz: `Mavzu ${id}` } : null,
  correctCount: percent >= 100 ? 2 : percent >= 50 ? 1 : 0,
  totalCount: 2,
  percent,
});

const article = {
  id: 'art-1',
  legacyId: null,
  slug: 'mehnat-shartnomasi',
  category: 'mehnat-huquqi',
  relatedTopicId: 'b',
  title: 'Mehnat shartnomasi',
  summary: 'Qisqa',
  authorName: 'Nodirbek Jalilov',
  publishedAt: null,
  updatedAt: '2026-02-15T10:00:00.000Z',
  readingMinutes: 3,
  contentLocale: 'uz',
};

function renderNextSteps(breakdown: readonly TopicBreakdownItem[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={client}>
        <ResultNextSteps breakdown={breakdown} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function stubArticles(status = 200) {
  const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      return new Promise<Response>(() => undefined);
    }
    return Promise.resolve(
      new Response(JSON.stringify({ items: [article], page: 1, size: 50, total: 1 }), { status }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('ResultNextSteps', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the three weakest topics, lowest first, skipping unknown ones', async () => {
    const user = userEvent.setup();
    const fetchMock = stubArticles();

    renderNextSteps([
      topic('a', 50),
      topic('b', 0),
      topic(null, 0),
      topic('c', 69),
      topic('d', 60),
      topic('e', 100),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Mavzu b');
    expect(rows[0]).toHaveTextContent('0 / 2 toʻgʻri');
    expect(rows[1]).toHaveTextContent('Mavzu a');
    expect(rows[2]).toHaveTextContent('Mavzu d');

    await waitFor(() =>
      expect(
        within(rows[0]!).getByRole('link', { name: uzMessages.nextSteps.readArticle }),
      ).toHaveAttribute('href', ROUTES.articleDetail(article.slug)),
    );
    expect(within(rows[1]!).queryByRole('link')).not.toBeInTheDocument();

    await user.click(
      within(rows[1]!).getByRole('button', { name: uzMessages.nextSteps.topicTest }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/attempts',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ kind: 'practice', topicId: 'a', timerMinutes: 30 }),
        }),
      ),
    );
  });

  it('keeps the topic tests when articles cannot be loaded', async () => {
    const fetchMock = stubArticles(500);

    renderNextSteps([topic('b', 0)]);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(
      screen.getByRole('button', { name: uzMessages.nextSteps.topicTest }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: uzMessages.nextSteps.readArticle }),
    ).not.toBeInTheDocument();
  });

  it('points to the exam when no topic is weak', () => {
    renderNextSteps([topic('a', 70), topic('b', 100)]);

    expect(screen.getByRole('link', { name: uzMessages.nextSteps.examLink })).toHaveAttribute(
      'href',
      ROUTES.exam,
    );
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('renders nothing without any known topic', () => {
    const { container } = renderNextSteps([topic(null, 0)]);

    expect(container).toBeEmptyDOMElement();
  });
});
