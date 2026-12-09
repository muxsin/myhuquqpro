import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AdminVideosView } from './admin-videos-view';

const t = uzMessages.admin.videos;

const video = {
  id: 'v-1',
  title: { uz: 'Mehnat shartnomasi', ru: 'Трудовой договор' },
  topicId: null,
  youtubeId: 'dQw4w9WgXcQ',
};

afterEach(() => vi.unstubAllGlobals());

describe('AdminVideosView', () => {
  it('prefills the YouTube link and all three locales when editing', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [video] }), { status: 200 })),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="uz" messages={uzMessages}>
          <AdminVideosView />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    await screen.findByText('Mehnat shartnomasi');
    await user.click(screen.getByRole('button', { name: 'Tahrirlash: Mehnat shartnomasi' }));

    expect(screen.getByLabelText(t.fields.url)).toHaveValue(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(screen.getByLabelText(`${t.fields.title} (RU)`)).toHaveValue('Трудовой договор');
    expect(screen.getByLabelText(`${t.fields.title} (EN)`)).toHaveValue('');
  });
});
