import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notebookKeys, type NotebookResponse } from '@/entities/attempt';
import { resetAuthRefreshState } from '@/shared/api';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { NotebookList } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  };
});

const wrongResponse: NotebookResponse = {
  items: [
    {
      questionId: 'q-w1',
      topicId: 'constitution',
      topicName: { uz: 'Konstitutsiya' },
      type: 'mcq',
      text: { uz: 'Xato savol 1' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 1,
      displayAnswer: null,
      explanation: { uz: 'Izoh' },
      wrongAt: '2026-12-04T12:00:00.000Z',
      savedAt: null,
    },
  ],
  counts: { wrong: 1, saved: 0 },
};

describe('widgets/notebook-list', () => {
  beforeEach(() => {
    resetAuthRefreshState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders wrong items, switches to saved empty tab, and removes wrong item', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/me/notebook/wrong/') && init?.method === 'DELETE') {
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }
      if (url.includes('tab=saved')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], counts: { wrong: 1, saved: 0 } }), {
            status: 200,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify(wrongResponse), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    client.setQueryData(notebookKeys.tab('wrong'), wrongResponse);

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <NotebookList />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Xato savol 1')).toBeInTheDocument();
    expect(screen.getByText('B. B')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: uzMessages.practice.notebookPractice }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: uzMessages.practice.notebookClear }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.practice.notebookRemove }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/me/notebook/wrong/q-w1'),
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );

    await user.click(screen.getByRole('tab', { name: /Saqlanganlar/ }));
    expect(await screen.findByText(uzMessages.practice.notebookSavedEmpty)).toBeInTheDocument();
  });
});
