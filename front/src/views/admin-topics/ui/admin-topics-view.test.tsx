import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { Toaster } from '@/shared/ui';
import { AdminTopicsView } from './admin-topics-view';

const t = uzMessages.admin.topics;

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminTopicsView />
        <Toaster />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const topic = {
  id: 'civil',
  sort: 1,
  icon: 'scale',
  name: { uz: 'Fuqarolik huquqi' },
  description: { uz: 'Asoslar' },
  questionCount: 12,
  lectureCount: 3,
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminTopicsView', () => {
  it('lists topics with counts', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ items: [topic] })));
    renderView();
    expect(await screen.findByText('Fuqarolik huquqi')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('shows the empty and forbidden states', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ items: [] })));
    const { unmount } = renderView();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
    unmount();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'FORBIDDEN', message: 'no' } }, 403)),
    );
    renderView();
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument();
  });

  it('shows the conflict message when the topic still has content', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
        Promise.resolve(
          init?.method === 'DELETE'
            ? json({ error: { code: 'CONFLICT', message: 'has content' } }, 409)
            : json({ items: [topic] }),
        ),
      ),
    );
    renderView();
    await screen.findByText('Fuqarolik huquqi');

    await user.click(screen.getByRole('button', { name: 'Mavzuni oʻchirish: Fuqarolik huquqi' }));
    await user.click(screen.getByRole('button', { name: t.delete.confirm }));

    expect(await screen.findByText(t.delete.errors.conflict)).toBeInTheDocument();
  });

  it('validates the create form before sending', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(json({ items: [] }));
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    await screen.findByText(t.emptyTitle);

    await user.click(screen.getByRole('button', { name: t.create }));
    await user.click(screen.getByRole('button', { name: t.form.submit }));

    expect(await screen.findByText(t.form.errors.id)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
