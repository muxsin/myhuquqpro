import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheatsheetResponse } from '@/entities/cheatsheet';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CheatsheetView } from './index';

const sampleCheatsheet: CheatsheetResponse = {
  items: [
    {
      id: 'cs-row-2',
      position: 2,
      topic: { uz: 'Jinoyat huquqi' },
      metric: { uz: '14 yosh' },
      rule: { uz: 'Ogʻir jinoyatlar uchun jinoiy javobgarlik yoshi.' },
    },
    {
      id: 'cs-row-1',
      position: 1,
      topic: { uz: 'Konstitutsiya' },
      metric: { uz: '18 yosh' },
      rule: { uz: 'Saylovda ovoz berish huquqi.' },
    },
  ],
};

describe('views/cheatsheet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders semantic table sorted by position with cs-* anchors and immediate search', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={new QueryClient()}>
          <CheatsheetView initialData={sampleCheatsheet} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(document.getElementById('cs-1')).not.toBeNull();
    expect(document.getElementById('cs-2')).not.toBeNull();
    expect(document.querySelectorAll('[id="cs-1"]')).toHaveLength(1);

    const searchInput = screen.getByRole('searchbox', { name: uzMessages.cheatsheet.searchLabel });
    await user.type(searchInput, '18 yosh');

    expect(screen.getByText('Konstitutsiya')).toBeInTheDocument();
    expect(screen.queryByText('Jinoyat huquqi')).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'mavjud-emas');
    expect(screen.getByText(uzMessages.cheatsheet.noMatch)).toBeInTheDocument();
  });

  it('shows loading skeleton and error state on failed client fetch', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))),
    );

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <CheatsheetView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('status', { name: uzMessages.common.loading })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(uzMessages.cheatsheet.loadError)).toBeInTheDocument(),
    );
  });
});
