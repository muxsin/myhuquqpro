import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminProCodesView } from './admin-pro-codes-view';

const t = uzMessages.admin.proCodes;

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminProCodesView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const codeItem = {
  id: 'c-1',
  codeHint: 'K7M2',
  durationDays: 30,
  maxUses: 1,
  usesCount: 0,
  expiresAt: null,
  note: 'Telegram aksiyasi',
  state: 'active',
  createdAt: '2026-12-01T10:00:00.000Z',
  revokedAt: null,
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminProCodesView', () => {
  it('lists codes with a revoke action for active codes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ items: [codeItem], total: 1, page: 1, size: 20 })),
    );
    renderView();
    expect(await screen.findByText('Telegram aksiyasi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.revoke.open })).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ items: [], total: 0, page: 1, size: 20 })),
    );
    renderView();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  it('shows the forbidden state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'FORBIDDEN', message: 'no' } }, 403)),
    );
    renderView();
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument();
  });

  it('creates a code and shows it once with the warning', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Promise.resolve(json({ ...codeItem, id: 'c-2', code: 'ABCD-EFGH-JKLM' }, 201));
      }
      return Promise.resolve(json({ items: [], total: 0, page: 1, size: 20 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    await screen.findByText(t.emptyTitle);

    await user.click(screen.getByRole('button', { name: t.create.open }));
    await user.click(screen.getByRole('button', { name: t.create.submit }));

    expect(await screen.findByText('ABCD-EFGH-JKLM')).toBeInTheDocument();
    expect(screen.getByText(/Kod faqat hozir/)).toBeInTheDocument();
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts).toHaveLength(1);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: t.create.copy })).toBeInTheDocument(),
    );
  });
});
