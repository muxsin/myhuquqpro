import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import type { VideoItem } from '@/entities/video';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { VideoCard } from './index';

const sampleVideo: VideoItem = {
  id: 'vid-1',
  title: { uz: 'Konstitutsiya sharhi', ru: 'Обзор Конституции', en: 'Constitution overview' },
  topicId: 'konstitutsiya',
  topicName: { uz: 'Konstitutsiya', ru: 'Конституция', en: 'Constitution' },
  youtubeId: 'dQw4w9WgXcQ',
  position: 0,
  createdAt: '2026-12-08T10:00:00.000Z',
};

describe('features/play-video', () => {
  it('renders thumbnail, badge, title, and play button with zero iframes when inactive', async () => {
    const user = userEvent.setup();
    const onPlay = vi.fn();
    const onClose = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <VideoCard video={sampleVideo} isActive={false} onPlay={onPlay} onClose={onClose} />
      </NextIntlClientProvider>,
    );

    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByText('Konstitutsiya')).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiya sharhi')).toBeInTheDocument();

    const thumb = screen.getByRole('img', { name: 'Konstitutsiya sharhi' });
    expect(thumb.getAttribute('src')).toContain('i.ytimg.com');
    expect(thumb).toHaveAttribute(
      'sizes',
      '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
    );

    await user.click(screen.getByRole('button', { name: uzMessages.video.play }));
    expect(onPlay).toHaveBeenCalledWith('vid-1');
  });

  it('swaps thumbnail for youtube-nocookie iframe and shows close button when active', async () => {
    const user = userEvent.setup();
    const onPlay = vi.fn();
    const onClose = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <VideoCard video={sampleVideo} isActive={true} onPlay={onPlay} onClose={onClose} />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const iframe = screen.getByTitle('Konstitutsiya sharhi');
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0',
    );

    await user.click(screen.getByRole('button', { name: uzMessages.video.closePlayer }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
