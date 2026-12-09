import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { ImportQuestionsButton } from './import-questions-button';

const t = uzMessages.admin.questions.import;

function renderButton() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <ImportQuestionsButton />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function jsonFile(content: string): File {
  return new File([content], 'questions.json', { type: 'application/json' });
}

afterEach(() => vi.unstubAllGlobals());

describe('ImportQuestionsButton', () => {
  it('shows the dry-run summary and confirms the import', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
      Promise.resolve(
        json({
          create: 2,
          update: 1,
          unchanged: 0,
          errors: [],
          applied: String(input).includes('dryRun=false'),
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderButton();

    await user.click(screen.getByRole('button', { name: t.open }));
    await user.upload(screen.getByLabelText(t.fileLabel), jsonFile('[{"id":"q_1"}]'));

    const confirm = screen.getByRole('button', { name: t.confirm });
    expect(await screen.findByText(t.summary.create)).toBeInTheDocument();
    await vi.waitFor(() => expect(confirm).not.toHaveAttribute('aria-disabled', 'true'));
    await user.click(confirm);

    await vi.waitFor(() => {
      const urls = fetchMock.mock.calls.map(([url]) => String(url));
      expect(urls[0]).toContain('dryRun=true');
      expect(urls[1]).toContain('dryRun=false');
    });
  });

  it('lists errors and keeps the import disabled', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        json({
          create: 0,
          update: 0,
          unchanged: 0,
          errors: [{ index: 0, path: 'topicId', message: 'Topic does not exist' }],
          applied: false,
        }),
      ),
    );
    renderButton();

    await user.click(screen.getByRole('button', { name: t.open }));
    await user.upload(screen.getByLabelText(t.fileLabel), jsonFile('[{"id":"q_1"}]'));

    const list = await screen.findByRole('list', { name: t.errorsList });
    expect(list).toHaveTextContent('Topic does not exist');
    expect(screen.getByRole('button', { name: t.confirm })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('rejects a file that is not JSON without calling the api', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderButton();

    await user.click(screen.getByRole('button', { name: t.open }));
    await user.upload(screen.getByLabelText(t.fileLabel), jsonFile('not json'));

    expect(await screen.findByText(t.fileErrors.badJson)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
