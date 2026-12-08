import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type * as NextNavigationModule from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArticleCardDto, ArticleListResponse } from '@/entities/article';
import { resetAuthRefreshState } from '@/shared/api';
import { CONTACTS, ROUTES } from '@/shared/config';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ArticlesView } from './index';

const { replaceMock, searchParamsState } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  searchParamsState: { current: new URLSearchParams() },
}));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof NextNavigationModule>('next/navigation');
  return {
    ...actual,
    useSearchParams: () => searchParamsState.current,
  };
});

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ replace: replaceMock }),
  };
});

const sampleArticles: readonly ArticleCardDto[] = [
  {
    id: 'art-1',
    legacyId: 'art1',
    slug: 'konstitutsiya-asoslari',
    category: 'konstitutsiya',
    relatedTopicId: 'konstitutsiya',
    title: 'Konstitutsiya asoslari',
    summary: 'Asosiy qoidalar va fuqarolik huquqlari.',
    authorName: 'Nodirbek Jalilov',
    publishedAt: '2026-02-15T10:00:00.000Z',
    updatedAt: '2026-02-15T10:00:00.000Z',
    readingMinutes: 5,
    contentLocale: 'uz',
  },
  {
    id: 'art-2',
    legacyId: 'art2',
    slug: 'oila-kodeksi-sharhi',
    category: 'oila-huquqi',
    relatedTopicId: 'oila',
    title: 'Oila kodeksi sharhi',
    summary: 'Nikoh va oilaviy munosabatlar tartibi.',
    authorName: 'Nodirbek Jalilov',
    publishedAt: '2026-02-16T10:00:00.000Z',
    updatedAt: '2026-02-16T10:00:00.000Z',
    readingMinutes: 6,
    contentLocale: 'uz',
  },
];

function renderArticlesView(options?: {
  initialData?: ArticleListResponse;
  initialCategory?: 'all' | 'konstitutsiya' | 'jinoyat-huquqi';
}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        ...(options?.initialData ? { staleTime: Infinity } : {}),
      },
    },
  });

  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <QueryClientProvider client={queryClient}>
        <ArticlesView
          initialData={options?.initialData}
          initialCategory={options?.initialCategory}
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('views/articles', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    replaceMock.mockReset();
    searchParamsState.current = new URLSearchParams();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders header, Telegram paid-service link, 12 filter chips, and article cards', async () => {
    const user = userEvent.setup();
    renderArticlesView({
      initialData: { items: [...sampleArticles], page: 1, size: 50, total: 2 },
    });

    expect(
      screen.getByRole('heading', { level: 1, name: uzMessages.articles.title }),
    ).toBeInTheDocument();

    const telegramLink = screen.getByRole('link', {
      name: uzMessages.articles.paidServiceAction,
    });
    expect(telegramLink).toHaveAttribute('href', CONTACTS.telegramUrl);

    expect(screen.getAllByRole('button')).toHaveLength(12);
    expect(screen.getByText('Konstitutsiya asoslari')).toBeInTheDocument();
    expect(screen.getByText('Oila kodeksi sharhi')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Oila huquqi' }));
    expect(replaceMock).toHaveBeenCalledWith(`${ROUTES.articles}?kategoriya=oila-huquqi`, {
      scroll: false,
    });
    expect(screen.queryByText('Konstitutsiya asoslari')).not.toBeInTheDocument();
    expect(screen.getByText('Oila kodeksi sharhi')).toBeInTheDocument();
  });

  it('renders empty state with link to all articles when filtered category has no articles', () => {
    searchParamsState.current = new URLSearchParams('kategoriya=jinoyat-huquqi');
    renderArticlesView({
      initialData: { items: [...sampleArticles], page: 1, size: 50, total: 2 },
      initialCategory: 'jinoyat-huquqi',
    });

    expect(screen.getByText(uzMessages.articles.emptyTitle)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: uzMessages.articles.showAllCategories }),
    ).toHaveAttribute('href', ROUTES.articles);
  });

  it('renders loading and error states cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'SERVER_ERROR', message: 'fail' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    renderArticlesView();

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();

    expect(await screen.findByText(uzMessages.articles.loadError)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.common.retry })).toBeInTheDocument();
  });
});
