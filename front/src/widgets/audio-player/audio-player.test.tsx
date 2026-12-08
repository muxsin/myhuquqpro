import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AudioPlayer } from './index';

describe('widgets/audio-player', () => {
  it('displays title, status, speed options, and invokes pause/stop/rate handlers', async () => {
    const user = userEvent.setup();
    const onRateChange = vi.fn();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const onStop = vi.fn();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AudioPlayer
          title="Konstitutsiya"
          status="playing"
          rate={1.0}
          speechSupported={true}
          hasUzVoice={false}
          onRateChange={onRateChange}
          onPause={onPause}
          onResume={onResume}
          onStop={onStop}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('Konstitutsiya')).toBeInTheDocument();
    expect(screen.getByText(uzMessages.audio.status.playing)).toBeInTheDocument();
    expect(screen.getByText(uzMessages.audio.noUzVoiceNotice)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: '1.2x' }));
    expect(onRateChange).toHaveBeenCalledWith(1.2);

    await user.click(screen.getByRole('button', { name: uzMessages.audio.pause }));
    expect(onPause).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: uzMessages.audio.stop }));
    expect(onStop).toHaveBeenCalledOnce();
  });

  it('shows resume button when paused and unsupported notice when speech is unavailable', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();

    const { rerender } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AudioPlayer
          title="Konstitutsiya"
          status="paused"
          rate={1.0}
          speechSupported={true}
          hasUzVoice={true}
          onRateChange={vi.fn()}
          onPause={vi.fn()}
          onResume={onResume}
          onStop={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.audio.status.paused)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: uzMessages.audio.resume }));
    expect(onResume).toHaveBeenCalledOnce();

    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <AudioPlayer
          title={null}
          status="idle"
          rate={1.0}
          speechSupported={false}
          hasUzVoice={false}
          onRateChange={vi.fn()}
          onPause={vi.fn()}
          onResume={onResume}
          onStop={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.audio.speechUnsupported)).toBeInTheDocument();
    expect(screen.queryByText(uzMessages.audio.noUzVoiceNotice)).not.toBeInTheDocument();
  });
});
