import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminLecturesView } from './admin-lectures-view';

const t = uzMessages.admin.lectures;

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminLecturesView />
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
  questionCount: 0,
  lectureCount: 2,
};
const first = {
  id: '3f0c6a52-5f4e-4d4e-9a3b-0c2b3f1d6a11',
  topicId: 'civil',
  position: 1,
  heading: { uz: 'Kirish' },
};
const second = {
  id: '8a1d2c3e-1b2c-4d5e-8f60-1a2b3c4d5e6f',
  topicId: 'civil',
  position: 2,
  heading: { uz: 'Shartnoma' },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function stubApi(lectures: unknown[]) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/admin/topics')) return Promise.resolve(json({ items: [topic] }));
    if (url.includes('/admin/lectures/reorder')) {
      return Promise.resolve(json({ items: [second, first] }));
    }
    if (init?.method && init.method !== 'GET') return Promise.resolve(json({ ok: true }));
    return Promise.resolve(json({ items: lectures, total: lectures.length, page: 1, size: 50 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminLecturesView', () => {
  it('lists the lectures of the first topic', async () => {
    stubApi([first, second]);
    renderView();
    expect(await screen.findByText('Kirish')).toBeInTheDocument();
    expect(screen.getByText('Shartnoma')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    stubApi([]);
    renderView();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  it('sends the full id list in the new order on move down', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi([first, second]);
    renderView();
    await screen.findByText('Kirish');

    expect(screen.getByRole('button', { name: 'Yuqoriga: Kirish' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Pastga: Kirish' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/reorder'));
      expect(call).toBeDefined();
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({
        topicId: 'civil',
        ids: [second.id, first.id],
      });
    });
  });
});
