import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LegalEnglishResponse } from '@/entities/legal-term';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LegalEnglishView } from './index';

const { pushMock, usePathnameMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  usePathnameMock: vi.fn(() => '/legal-english'),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: pushMock, replace: vi.fn() }),
    usePathname: usePathnameMock,
  };
});

const sampleData: LegalEnglishResponse = {
  terms: [
    {
      id: 'le-1',
      en: 'Jurisdiction',
      translation: { uz: 'Yurisdiksiya' },
      category: 'court',
      example: null,
      position: 0,
    },
    {
      id: 'le-2',
      en: 'Statute',
      translation: { uz: 'Qonun' },
      category: 'law',
      example: null,
      position: 1,
    },
  ],
  collocations: [
    {
      id: 'col-1',
      position: 0,
      phrase: 'rule of law',
      meaning: { uz: 'qonun ustuvorligi' },
    },
  ],
};

describe('views/legal-english', () => {
  beforeEach(() => {
    pushMock.mockReset();
    usePathnameMock.mockReturnValue('/legal-english');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders flashcards, collocations, glossary, and starts legal_en attempt', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/legal-english')) {
        return Promise.resolve(new Response(JSON.stringify(sampleData), { status: 200 }));
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: 'attempt-le-1',
            kind: 'legal_en',
            mode: 'practice',
            source: null,
            retryOf: null,
            topicId: null,
            timerMinutes: null,
            status: 'active',
            serverNow: '2026-12-08T10:00:00.000Z',
            startedAt: '2026-12-08T10:00:00.000Z',
            deadlineAt: null,
            finishedAt: null,
            questionCount: 15,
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
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <LegalEnglishView initialData={sampleData} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getByText('rule of law')).toBeInTheDocument();
    expect(screen.getByText('qonun ustuvorligi')).toBeInTheDocument();
    expect(document.getElementById('le-1')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Legal English testi (15 savol)' }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/test/attempt-le-1'));
    const attemptCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/attempts'));
    expect(attemptCall).toBeDefined();
    const [, init] = attemptCall as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ kind: 'legal_en' });
  });

  it('renders error state when fetch fails without initialData', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))),
    );

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <LegalEnglishView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(uzMessages.legalEnglish.loadError)).toBeInTheDocument(),
    );
  });
});
