import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import enMessages from '@/shared/i18n/messages/en.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { SearchResponseSchema, type SearchResponse } from '../model/schemas';
import { GlobalSearch, QUICK_SEARCH_CHIPS } from './global-search';

const sampleResults: SearchResponse = {
  questions: [
    {
      id: 'q-1',
      topicId: 'mehnat',
      title: 'Mehnat shartnomasi muddati qancha?',
      link: '/testlar/mehnat',
    },
  ],
  cheatsheet: [
    {
      id: 'cs-1',
      title: 'Sinov muddati',
      rule: 'Umumiy muddat 3 oygacha',
      link: '/shpargalka#cs-1',
    },
  ],
  laws: [
    {
      id: 'law-1',
      number: 'OʻRQ-798',
      title: 'Mehnat kodeksi',
      link: '/maslahat#law-1',
    },
  ],
  articles: [
    {
      id: 'art-1',
      slug: 'mehnat-huquqi',
      title: 'Mehnat huquqi asoslari',
      summary: 'Xodim va ish beruvchi munosabatlari haqida.',
      link: '/maqolalar/mehnat-huquqi',
    },
  ],
  terms: [
    {
      id: 'term-1',
      title: 'Employment contract',
      translation: 'Mehnat shartnomasi',
      category: 'Labor',
      link: '/legal-english#term-1',
    },
  ],
};

const emptyResults: SearchResponse = {
  questions: [],
  cheatsheet: [],
  laws: [],
  articles: [],
  terms: [],
};

function renderSearch(initialQuery?: string, locale: 'uz' | 'en' = 'uz') {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        retryDelay: 0,
      },
    },
  });

  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'uz' ? uzMessages : enMessages}>
      <QueryClientProvider client={client}>
        <GlobalSearch initialQuery={initialQuery} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe('GlobalSearch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows min-length hint under 2 characters and does not fetch', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderSearch('a');

    expect(screen.getByText(uzMessages.search.minLengthHint)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('debounces typed search by 500 ms and renders grouped links', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(sampleResults), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    renderSearch();

    const input = screen.getByRole('searchbox', { name: uzMessages.search.inputLabel });
    fireEvent.change(input, { target: { value: 'mehnat' } });

    expect(fetchMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(500);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/search?q=mehnat&locale=uz');

    expect(
      await screen.findByRole('link', { name: /Mehnat shartnomasi muddati qancha\?/ }),
    ).toHaveAttribute('href', '/testlar/mehnat');
    expect(screen.getByRole('link', { name: /Sinov muddati/ })).toHaveAttribute(
      'href',
      '/shpargalka#cs-1',
    );
    expect(screen.getByRole('link', { name: /Mehnat kodeksi/ })).toHaveAttribute(
      'href',
      '/maslahat#law-1',
    );
    expect(screen.getByRole('link', { name: /Mehnat huquqi asoslari/ })).toHaveAttribute(
      'href',
      '/maqolalar/mehnat-huquqi',
    );
    expect(screen.getByRole('link', { name: /Employment contract/ })).toHaveAttribute(
      'href',
      '/legal-english#term-1',
    );
  });

  it('triggers immediate search when clicking a quick chip', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(sampleResults), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    renderSearch();

    for (const chip of QUICK_SEARCH_CHIPS) {
      expect(screen.getByRole('button', { name: chip })).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: 'Mehnat' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/search?q=Mehnat&locale=uz');
    expect(screen.getByRole('searchbox', { name: uzMessages.search.inputLabel })).toHaveValue(
      'Mehnat',
    );
  });

  it('cancels pending typed debounce when clicking a quick chip before 500 ms', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(sampleResults), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    renderSearch();

    const input = screen.getByRole('searchbox', { name: uzMessages.search.inputLabel });
    fireEvent.change(input, { target: { value: 'oila' } });

    fireEvent.click(screen.getByRole('button', { name: 'Mehnat' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/search?q=Mehnat&locale=uz');

    await vi.advanceTimersByTimeAsync(600);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('Mehnat');
  });

  it('renders loading, empty, and retryable error states', async () => {
    const user = userEvent.setup();
    let rejectNext = true;
    const fetchMock = vi.fn().mockImplementation(() => {
      if (rejectNext) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'SERVER_ERROR', message: 'Failed' } }), {
            status: 500,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify(emptyResults), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderSearch('konstitutsiya');

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();

    expect(await screen.findByRole('alert')).toHaveTextContent(uzMessages.search.errorTitle);

    rejectNext = false;
    await user.click(screen.getByRole('button', { name: uzMessages.common.retry }));

    expect(await screen.findByText(uzMessages.search.emptyTitle)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.search.emptyDescription)).toBeInTheDocument();
  });

  it('shows rate-limit message on 429 without auto-retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow down' } }), {
        status: 429,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderSearch('oila', 'en');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(enMessages.search.rateLimitTitle);
    expect(alert).toHaveTextContent(enMessages.search.rateLimitDescription);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('enforces search response schema limits', () => {
    expect(() =>
      SearchResponseSchema.parse({
        ...emptyResults,
        questions: Array.from({ length: 6 }, (_, index) => ({
          id: `q-${index}`,
          topicId: 't',
          title: 'Title',
          link: '/testlar/t',
        })),
      }),
    ).toThrow();
  });
});
