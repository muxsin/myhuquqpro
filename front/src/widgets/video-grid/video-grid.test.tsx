import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { TopicSummary } from '@/entities/topic';
import type { VideoItem } from '@/entities/video';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { VideoGrid } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const sampleTopics: readonly TopicSummary[] = [
  {
    id: 'konstitutsiya',
    sort: 1,
    icon: 'scale',
    name: { uz: 'Konstitutsiya' },
    description: { uz: 'Asosiy qonun' },
    practiceCount: 10,
  },
  {
    id: 'jinoyat',
    sort: 2,
    icon: 'gavel',
    name: { uz: 'Jinoyat huquqi' },
    description: { uz: 'Jinoyat kodeksi' },
    practiceCount: 10,
  },
];

const sampleVideos: readonly VideoItem[] = [
  {
    id: 'vid-1',
    title: { uz: 'Birinchi dars' },
    topicId: 'konstitutsiya',
    topicName: { uz: 'Konstitutsiya' },
    youtubeId: 'abc123def45',
    position: 0,
    createdAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'vid-2',
    title: { uz: 'Ikkinchi dars' },
    topicId: 'jinoyat',
    topicName: { uz: 'Jinoyat huquqi' },
    youtubeId: 'xyz987uvw12',
    position: 1,
    createdAt: '2026-12-08T10:00:00.000Z',
  },
];

describe('widgets/video-grid', () => {
  it('filters by topic chips and enforces single active player at a time', async () => {
    const user = userEvent.setup();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <VideoGrid videos={sampleVideos} topics={sampleTopics} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('button', { name: uzMessages.video.allTopics })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(document.querySelectorAll('iframe')).toHaveLength(0);

    const playButtons = screen.getAllByRole('button', { name: uzMessages.video.play });
    await user.click(playButtons[0]!);
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    expect(screen.getByTitle('Birinchi dars')).toBeInTheDocument();

    const remainingPlayButtons = screen.getAllByRole('button', { name: uzMessages.video.play });
    await user.click(remainingPlayButtons[0]!);
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    expect(screen.queryByTitle('Birinchi dars')).not.toBeInTheDocument();
    expect(screen.getByTitle('Ikkinchi dars')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Konstitutsiya' }));
    expect(screen.getByText('Birinchi dars')).toBeInTheDocument();
    expect(screen.queryByText('Ikkinchi dars')).not.toBeInTheDocument();
  });

  it('renders empty state linking to /testlar when no videos match', () => {
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <VideoGrid videos={[]} topics={sampleTopics} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.video.emptyTitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uzMessages.video.goToTests })).toHaveAttribute(
      'href',
      '/testlar',
    );
  });
});
