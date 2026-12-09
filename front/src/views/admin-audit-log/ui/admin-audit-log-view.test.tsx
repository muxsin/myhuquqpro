import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminAuditLogView } from './admin-audit-log-view';

const t = uzMessages.admin.auditLog;

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminAuditLogView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function mockFetch(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminAuditLogView', () => {
  it('shows the empty state', async () => {
    mockFetch(json({ items: [], nextCursor: null }));
    renderView();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  it('shows the forbidden state on 403', async () => {
    mockFetch(json({ error: { code: 'FORBIDDEN', message: 'no' } }, 403));
    renderView();
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument();
  });

  it('opens the detail sheet and renders values as text', async () => {
    mockFetch(
      json({
        items: [
          {
            id: '1',
            actorId: 'u1',
            actorName: 'Admin',
            action: 'article.update',
            entity: 'article',
            entityId: 'a1',
            before: { title: '<img src=x onerror=alert(1)>' },
            after: null,
            ip: null,
            createdAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        nextCursor: null,
      }),
    );
    renderView();
    await userEvent.click(await screen.findByRole('button', { name: t.columns.details }));
    const block = await screen.findByText(/onerror/);
    expect(block.tagName).toBe('PRE');
    expect(document.querySelector('img')).toBeNull();
  });
});
