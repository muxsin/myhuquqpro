import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminArticleEditor } from './admin-article-editor';

vi.mock('@/shared/i18n', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const t = uzMessages.admin.articles.editor;

function renderEditor(articleId?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminArticleEditor articleId={articleId} renderHtml={(html) => <div>{html}</div>} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminArticleEditor', () => {
  it('validates required fields before saving a new article', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ topics: [] })));
    vi.stubGlobal('fetch', fetchMock);
    renderEditor();
    await userEvent.click(screen.getByRole('button', { name: t.save }));
    expect(await screen.findByText(t.errors.categoryRequired)).toBeInTheDocument();
    expect(screen.getByText(t.errors.titleInvalid)).toBeInTheDocument();
    const writes = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(writes).toHaveLength(0);
  });

  it('shows the forbidden state when loading is rejected with 403', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'no' } }), {
          status: 403,
        }),
      ),
    );
    renderEditor('3f6b1a64-9b9f-4c9a-8f0e-0b6f5d6b9a11');
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument();
  });
});
