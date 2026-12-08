import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArticleCardDto, ArticleDetail } from '@/entities/article';
import { resetAuthRefreshState } from '@/shared/api';
import { CONTACTS, ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ArticleView } from './index';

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

const sampleArticle: ArticleDetail = {
  id: 'art-1',
  legacyId: 'art1',
  slug: 'konstitutsiya-asoslari',
  category: 'konstitutsiya',
  relatedTopicId: 'konstitutsiya',
  title: 'Konstitutsiya asoslari',
  summary: 'Asosiy qoidalar va huquqiy tamoyillar.',
  authorName: 'Nodirbek Jalilov',
  publishedAt: '2026-02-15T10:00:00.000Z',
  updatedAt: '2026-02-15T10:00:00.000Z',
  readingMinutes: 8,
  contentLocale: 'uz',
  html: '<h2 id="kirish">Kirish</h2><p>Konstitutsiya matni.</p><h3 id="tamoyillar">Tamoyillar</h3><p>Davomi.</p>',
  toc: [
    { id: 'kirish', text: 'Kirish', level: 2 },
    { id: 'tamoyillar', text: 'Tamoyillar', level: 3 },
  ],
};

const sampleRelated: readonly ArticleCardDto[] = [
  {
    id: 'art-2',
    legacyId: null,
    slug: 'konstitutsiya-2',
    category: 'konstitutsiya',
    relatedTopicId: 'konstitutsiya',
    title: 'Konstitutsiya 2',
    summary: 'Qoʻshimcha tahlil.',
    authorName: 'Nodirbek Jalilov',
    publishedAt: '2026-02-16T10:00:00.000Z',
    updatedAt: '2026-02-16T10:00:00.000Z',
    readingMinutes: 4,
    contentLocale: 'uz',
  },
];

function renderArticleView(article = sampleArticle, related = sampleRelated) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={queryClient}>
        <ArticleView article={article} related={related} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/article', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    pushMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders article reader, TOC anchors, copy link, related articles, and no donate block', () => {
    renderArticleView();

    expect(screen.getByRole('link', { name: uzMessages.articles.backToList })).toHaveAttribute(
      'href',
      ROUTES.articles,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: sampleArticle.title }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Nodirbek Jalilov').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('15.02.2026')).toBeInTheDocument();
    expect(screen.getByText('8 daqiqa')).toBeInTheDocument();

    const tocNav = screen.getByRole('navigation', { name: uzMessages.articles.tocTitle });
    expect(tocNav).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kirish' })).toHaveAttribute('href', '#kirish');
    expect(screen.getByRole('link', { name: 'Tamoyillar' })).toHaveAttribute('href', '#tamoyillar');

    expect(screen.getByRole('button', { name: uzMessages.articles.copyLink })).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiya 2')).toBeInTheDocument();
    expect(screen.queryByText(CONTACTS.cardNumber)).not.toBeInTheDocument();
  });

  it('starts guest practice attempt when clicking Mavzu boʻyicha test', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'att-1',
          kind: 'practice',
          mode: 'practice',
          source: null,
          retryOf: null,
          topicId: 'konstitutsiya',
          timerMinutes: 0,
          status: 'active',
          serverNow: '2026-02-15T10:00:00.000Z',
          startedAt: '2026-02-15T10:00:00.000Z',
          deadlineAt: null,
          finishedAt: null,
          questionCount: 10,
          correctCount: 0,
          percent: null,
          grade: null,
          coinsAwarded: 0,
          xpAwarded: 0,
          items: [],
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderArticleView();

    await user.click(screen.getByRole('button', { name: uzMessages.articles.topicPracticeBtn }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/attempts',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            kind: 'practice',
            topicId: 'konstitutsiya',
            timerMinutes: 0,
          }),
        }),
      );
    });
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith(ROUTES.testAttempt('att-1'));
    });
  });
});
