import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { z } from 'zod';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { I18nTextSchema, pickI18nText } from '@/shared/lib';
import type { OrderedListConfig } from '../model/types';
import { AdminOrderedList } from './admin-ordered-list';

const ItemSchema = z.object({ id: z.string(), title: I18nTextSchema, number: z.string() });
type Item = z.infer<typeof ItemSchema>;

const CONFIG: OrderedListConfig<Item> = {
  section: 'laws',
  endpoint: '/admin/laws',
  itemSchema: ItemSchema,
  fields: [
    { name: 'number', kind: 'text', required: true, maxLength: 300 },
    { name: 'title', kind: 'i18n', maxLength: 300 },
  ],
  columns: [{ id: 'title', render: (item, { locale }) => pickI18nText(item.title, locale) }],
  getLabel: (item, locale) => pickI18nText(item.title, locale),
};

const t = uzMessages.admin.laws;
const tc = uzMessages.admin.content;

const items: Item[] = [
  { id: 'a1', number: '1', title: { uz: 'Mehnat kodeksi' } },
  { id: 'b2', number: '2', title: { uz: 'Fuqarolik kodeksi' } },
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminOrderedList config={CONFIG} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function callsWith(fetchMock: ReturnType<typeof vi.fn>, method: string) {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === method);
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminOrderedList', () => {
  it('posts the full id order when a row moves down', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(
          init?.method === 'POST' ? json({ items: [items[1], items[0]] }) : json({ items }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    renderList();

    await screen.findByText('Mehnat kodeksi');
    await user.click(screen.getByRole('button', { name: 'Pastga siljitish: Mehnat kodeksi' }));

    await waitFor(() => expect(callsWith(fetchMock, 'POST')).toHaveLength(1));
    const [url, init] = callsWith(fetchMock, 'POST')[0] ?? [];
    expect(String(url)).toContain('/admin/laws/reorder');
    expect(JSON.parse(String(init?.body))).toEqual({ ids: ['b2', 'a1'] });
  });

  it('disables moving the first row up and the last row down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ items })));
    renderList();
    await screen.findByText('Mehnat kodeksi');

    expect(
      screen.getByRole('button', { name: 'Yuqoriga siljitish: Mehnat kodeksi' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('button', { name: 'Pastga siljitish: Fuqarolik kodeksi' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('deletes an item after confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(init?.method === 'DELETE' ? json({ id: 'a1' }) : json({ items })),
      );
    vi.stubGlobal('fetch', fetchMock);
    renderList();
    await screen.findByText('Mehnat kodeksi');

    await user.click(screen.getByRole('button', { name: 'Oʻchirish: Mehnat kodeksi' }));
    expect(callsWith(fetchMock, 'DELETE')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: tc.delete.confirm }));

    await waitFor(() => expect(callsWith(fetchMock, 'DELETE')).toHaveLength(1));
    expect(String(callsWith(fetchMock, 'DELETE')[0]?.[0])).toContain('/admin/laws/a1');
  });

  it('creates an item from the side sheet and drops empty locales', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(
          init?.method === 'POST'
            ? json({ item: { id: 'c3', number: '3', title: { uz: 'Soliq kodeksi' } } }, 201)
            : json({ items }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    renderList();
    await screen.findByText('Mehnat kodeksi');

    await user.click(screen.getAllByRole('button', { name: t.add })[0] as HTMLElement);
    await user.click(screen.getByRole('button', { name: tc.save }));
    expect(callsWith(fetchMock, 'POST')).toHaveLength(0);
    expect(screen.getAllByText(tc.fieldErrors.required).length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText(t.fields.number), '3');
    await user.type(screen.getByLabelText(`${t.fields.title} (UZ)`), 'Soliq kodeksi');
    await user.click(screen.getByRole('button', { name: tc.save }));

    await waitFor(() => expect(callsWith(fetchMock, 'POST')).toHaveLength(1));
    expect(JSON.parse(String(callsWith(fetchMock, 'POST')[0]?.[1]?.body))).toEqual({
      number: '3',
      title: { uz: 'Soliq kodeksi' },
    });
  });

  it('shows the empty state', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ items: [] })));
    renderList();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  it('shows the forbidden state without a retry action', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }, 403)),
    );
    renderList();
    expect(await screen.findByText(tc.forbiddenTitle)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tc.retry })).not.toBeInTheDocument();
  });

  it('shows the error state with retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'INTERNAL', message: 'Boom' } }, 500)),
    );
    renderList();
    expect(await screen.findByText(tc.errorTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tc.retry })).toBeInTheDocument();
  });
});
