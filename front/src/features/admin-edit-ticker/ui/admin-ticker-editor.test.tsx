import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminTickerEditor } from './admin-ticker-editor';

const t = uzMessages.admin.ticker;

const ticker = {
  lines: [
    { text: { uz: 'Yangi testlar qoʻshildi', ru: 'Добавлены новые тесты' }, url: null },
    { text: { uz: 'PRO aksiyasi' }, url: 'https://myhuquq.pro/pro' },
  ],
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function renderEditor() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminTickerEditor />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function callsWith(fetchMock: ReturnType<typeof vi.fn>, method: string) {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === method);
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminTickerEditor', () => {
  it('saves edited lines with PUT', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(json(init?.method === 'PUT' ? ticker : ticker)),
      );
    vi.stubGlobal('fetch', fetchMock);
    renderEditor();

    const first = await screen.findByLabelText(
      t.text.replace('{locale}', 'UZ').replace('{number}', '1'),
    );
    await user.clear(first);
    await user.type(first, 'Yangi matn');
    await user.click(screen.getByRole('button', { name: t.save }));

    await waitFor(() => expect(callsWith(fetchMock, 'PUT')).toHaveLength(1));
    const body = JSON.parse(String(callsWith(fetchMock, 'PUT')[0]?.[1]?.body)) as {
      lines: { text: Record<string, string>; url: string | null }[];
    };
    expect(body.lines).toHaveLength(2);
    expect(body.lines[0]).toEqual({
      text: { uz: 'Yangi matn', ru: 'Добавлены новые тесты' },
      url: null,
    });
    expect(body.lines[1]?.url).toBe('https://myhuquq.pro/pro');
  });

  it('blocks a non-https link', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(json(ticker));
    vi.stubGlobal('fetch', fetchMock);
    renderEditor();

    const url = await screen.findByLabelText(t.url.replace('{number}', '1'));
    await user.type(url, 'http://example.com');
    await user.click(screen.getByRole('button', { name: t.save }));

    expect(await screen.findByText(t.fieldErrors.url)).toBeInTheDocument();
    expect(callsWith(fetchMock, 'PUT')).toHaveLength(0);
  });

  it('resets to defaults only after confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(json(ticker));
    vi.stubGlobal('fetch', fetchMock);
    renderEditor();

    await screen.findByLabelText(t.text.replace('{locale}', 'UZ').replace('{number}', '1'));
    await user.click(screen.getByRole('button', { name: t.reset.open }));
    expect(callsWith(fetchMock, 'POST')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: t.reset.confirm }));

    await waitFor(() => expect(callsWith(fetchMock, 'POST')).toHaveLength(1));
    expect(String(callsWith(fetchMock, 'POST')[0]?.[0])).toContain('/admin/ticker/reset');
  });

  it('shows the forbidden state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }, 403)),
    );
    renderEditor();
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument();
  });

  it('shows the error state with retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'INTERNAL', message: 'Boom' } }, 500)),
    );
    renderEditor();
    expect(await screen.findByText(t.errorTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.retry })).toBeInTheDocument();
  });
});
