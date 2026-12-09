import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminUsersView } from './admin-users-view';

const t = uzMessages.admin.users;

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminUsersView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const baseUser = {
  id: 'u-2',
  name: 'Aziza Karimova',
  email: 'aziza@example.uz',
  role: 'user',
  isOwner: false,
  coins: 120,
  proUntil: null,
  status: 'active',
  blockedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
};

function stubFetch(handler: (url: string) => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => Promise.resolve(handler(String(input)))),
  );
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminUsersView', () => {
  it('lists users with block and PRO actions', async () => {
    stubFetch((url) =>
      url.includes('/admin/users')
        ? json({ items: [baseUser], total: 1, page: 1, size: 20 })
        : json({ error: { code: 'UNAUTHORIZED', message: 'no' } }, 401),
    );
    renderView();
    expect(screen.getByRole('heading', { level: 1, name: t.title })).toBeInTheDocument();
    expect(await screen.findByText('Aziza Karimova')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.block.block })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.pro.open })).toBeInTheDocument();
  });

  it('hides block for the owner', async () => {
    stubFetch(() =>
      json({
        items: [{ ...baseUser, id: 'u-1', name: 'Muxsinjon', role: 'admin', isOwner: true }],
        total: 1,
        page: 1,
        size: 20,
      }),
    );
    renderView();
    expect(await screen.findByText('Muxsinjon')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.block.block })).not.toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    stubFetch(() => json({ items: [], total: 0, page: 1, size: 20 }));
    renderView();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  it('shows the forbidden state without retry', async () => {
    stubFetch(() => json({ error: { code: 'FORBIDDEN', message: 'no' } }, 403));
    renderView();
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.retry })).not.toBeInTheDocument();
  });

  it('shows the error state with retry', async () => {
    stubFetch(() => json({ error: { code: 'INTERNAL', message: 'boom' } }, 500));
    renderView();
    expect(await screen.findByText(t.errorTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.retry })).toBeInTheDocument();
  });
});
