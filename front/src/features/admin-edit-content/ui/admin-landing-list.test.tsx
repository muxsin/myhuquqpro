import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminLandingList } from './admin-landing-list';

const t = uzMessages.admin.landingPages;
const tc = uzMessages.admin.content;

const page = {
  slug: 'aliment-undirish-tartibi',
  title: { uz: 'Aliment undirish' },
  description: { uz: 'Tavsif' },
  keywords: { uz: 'aliment' },
  pill: { uz: 'Oila huquqi' },
  h1: { uz: 'Aliment undirish tartibi' },
  lead: { uz: 'Qisqa matn' },
  blocks: [{ heading: { uz: 'Birinchi' }, body: { uz: 'Matn' } }],
  updatedAt: '2026-12-01T10:00:00.000Z',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminLandingList />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminLandingList', () => {
  it('edits a page and patches the full content with blocks', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(init?.method === 'PATCH' ? json({ item: page }) : json({ items: [page] })),
      );
    vi.stubGlobal('fetch', fetchMock);
    renderList();

    await screen.findByText('Aliment undirish');
    await user.click(screen.getByRole('button', { name: `${tc.edit}: ${page.slug}` }));
    await user.click(screen.getByRole('button', { name: t.addBlock }));
    await user.type(screen.getByLabelText(`${t.fields.heading} (2) (UZ)`), 'Ikkinchi');
    await user.type(screen.getByLabelText(`${t.fields.body} (2) (UZ)`), 'Ikkinchi matn');
    await user.click(screen.getByRole('button', { name: tc.save }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1),
    );
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(String(call?.[0])).toContain(`/admin/landing-pages/${page.slug}`);
    const body = JSON.parse(String(call?.[1]?.body)) as { blocks: unknown[]; h1: unknown };
    expect(body.h1).toEqual({ uz: 'Aliment undirish tartibi' });
    expect(body.blocks).toEqual([
      page.blocks[0],
      { heading: { uz: 'Ikkinchi' }, body: { uz: 'Ikkinchi matn' } },
    ]);
  });

  it('does not allow removing the last block', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ items: [page] })));
    renderList();

    await screen.findByText('Aliment undirish');
    await user.click(screen.getByRole('button', { name: `${tc.edit}: ${page.slug}` }));
    expect(
      screen.getByRole('button', { name: t.removeBlock.replace('{number}', '1') }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows the empty state', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ items: [] })));
    renderList();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  it('shows the forbidden state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }, 403)),
    );
    renderList();
    expect(await screen.findByText(tc.forbiddenTitle)).toBeInTheDocument();
  });
});
