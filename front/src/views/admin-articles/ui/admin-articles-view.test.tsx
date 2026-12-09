import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminArticlesView } from './admin-articles-view';

const t = uzMessages.admin.articles;

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminArticlesView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const item = {
  id: '3f6b1a64-9b9f-4c9a-8f0e-0b6f5d6b9a11',
  legacyId: null,
  slug: 'mehnat-shartnomasi',
  category: 'mehnat-huquqi',
  relatedTopicId: null,
  title: { uz: 'Mehnat shartnomasi' },
  summary: { uz: 'Qisqacha tavsif matni' },
  authorName: 'Nodirbek Jalilov',
  status: 'draft',
  publishedAt: null,
  readingMinutes: 3,
  slugLocked: false,
  createdBy: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
};

afterEach(() => vi.unstubAllGlobals());

describe('AdminArticlesView', () => {
  it('lists articles with a status badge', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ items: [item], page: 1, size: 20, total: 1 })),
        ),
    );
    renderView();
    expect(await screen.findByRole('link', { name: 'Mehnat shartnomasi' })).toBeInTheDocument();
    expect(screen.getAllByText(t.status.draft).length).toBeGreaterThan(0);
  });

  it('shows the empty state', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ items: [], page: 1, size: 20, total: 0 })),
        ),
    );
    renderView();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  it('shows the error state with retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: { code: 'X', message: 'x' } }), { status: 500 }),
        ),
    );
    renderView();
    expect(await screen.findByText(t.errorTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.retry })).toBeInTheDocument();
  });
});
