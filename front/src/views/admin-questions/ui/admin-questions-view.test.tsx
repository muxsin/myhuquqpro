import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminQuestionsView } from './admin-questions-view';

const t = uzMessages.admin.questions;

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AdminQuestionsView />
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
  questionCount: 2,
  lectureCount: 0,
};

const base = {
  topicId: 'civil',
  bank: 'practice',
  type: 'mcq',
  scenarioSetId: null,
  scenarioText: null,
  options: [{ uz: 'a' }, { uz: 'b' }, { uz: 'c' }, { uz: 'd' }],
  correctIndex: 1,
  acceptedAnswers: null,
  displayAnswer: null,
  explanation: null,
  isActive: true,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};
const editable = { ...base, id: 'q_1', text: { uz: 'Birinchi savol' }, readOnly: false };
const locked = {
  ...base,
  id: 'le_1',
  bank: 'legal_en',
  text: { uz: 'Inglizcha savol' },
  readOnly: true,
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function stubApi(items: unknown[], status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      if (String(input).includes('/admin/topics')) return Promise.resolve(json({ items: [topic] }));
      if (status !== 200) {
        return Promise.resolve(json({ error: { code: 'FORBIDDEN', message: 'no' } }, status));
      }
      return Promise.resolve(json({ items, total: items.length, page: 1, size: 20 }));
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('AdminQuestionsView', () => {
  it('lists questions and hides actions on read-only rows', async () => {
    stubApi([editable, locked]);
    renderView();
    expect(await screen.findByText('Birinchi savol')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Savolni tahrirlash: q_1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Savolni tahrirlash: le_1' })).toBeNull();
    expect(screen.getByText(t.readOnly)).toBeInTheDocument();
  });

  it('shows the empty and forbidden states', async () => {
    stubApi([]);
    const { unmount } = renderView();
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
    unmount();

    stubApi([], 403);
    renderView();
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument();
  });

  it('warns about answer-key changes when editing and switches the form by type', async () => {
    const user = userEvent.setup();
    stubApi([editable]);
    renderView();
    await user.click(await screen.findByRole('button', { name: 'Savolni tahrirlash: q_1' }));

    expect(await screen.findByRole('note')).toHaveTextContent(t.form.editWarning);
    expect(screen.getByLabelText(`${t.form.option.replace('{number}', '1')}`)).toBeInTheDocument();
    expect(screen.queryByLabelText(t.form.acceptedAnswers)).toBeNull();
  });

  it('blocks saving a new question with empty fields', async () => {
    const user = userEvent.setup();
    stubApi([editable]);
    renderView();
    await screen.findByText('Birinchi savol');

    await user.click(screen.getByRole('button', { name: t.create }));
    await user.click(screen.getByRole('button', { name: t.form.submit }));

    expect(await screen.findByText(t.form.errors.text)).toBeInTheDocument();
  });
});
