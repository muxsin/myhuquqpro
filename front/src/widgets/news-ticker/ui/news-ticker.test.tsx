import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import type { TickerLine } from '@/entities/site';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { NewsTicker } from './news-ticker';

function renderTicker(lines: readonly TickerLine[]) {
  return render(
    <NextIntlClientProvider locale="uz" messages={uzMessages}>
      <NewsTicker lines={lines} />
    </NextIntlClientProvider>,
  );
}

describe('NewsTicker', () => {
  it('returns null when lines are empty', () => {
    const { container } = renderTicker([]);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders valid http(s) links, rejects unsafe URLs, and renders markup as literal text', () => {
    renderTicker([
      {
        text: { uz: 'Rasmiy hujjatlar' },
        url: 'https://lex.uz',
      },
      {
        text: { uz: 'Xavfli havola' },
        url: 'javascript:alert(1)',
      },
      {
        text: { uz: '<img src=x onerror=alert(1)>' },
        url: null,
      },
    ]);

    expect(screen.getByRole('region', { name: uzMessages.ticker.regionLabel })).toBeInTheDocument();
    expect(screen.getByText(uzMessages.ticker.badge)).toBeInTheDocument();

    const safeLink = screen.getByRole('link', { name: 'Rasmiy hujjatlar' });
    expect(safeLink).toHaveAttribute('href', 'https://lex.uz/');
    expect(safeLink).toHaveAttribute('target', '_blank');
    expect(safeLink).toHaveAttribute('rel', 'noopener noreferrer nofollow');

    expect(screen.queryByRole('link', { name: 'Xavfli havola' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Xavfli havola').length).toBeGreaterThan(0);

    expect(screen.getAllByText('<img src=x onerror=alert(1)>').length).toBeGreaterThan(0);
    expect(document.querySelector('img')).toBeNull();
  });

  it('toggles pause state and data-paused attribute', async () => {
    const user = userEvent.setup();
    const { container } = renderTicker([
      {
        text: { uz: 'Yangi testlar' },
        url: 'https://myhuquqpro.uz/testlar',
      },
    ]);

    const track = container.querySelector('.ticker-track');
    expect(track).toHaveAttribute('data-paused', 'false');

    const pauseButton = screen.getByRole('button', { name: uzMessages.ticker.pause });
    expect(pauseButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(pauseButton);

    expect(track).toHaveAttribute('data-paused', 'true');
    const playButton = screen.getByRole('button', { name: uzMessages.ticker.play });
    expect(playButton).toHaveAttribute('aria-pressed', 'true');

    await user.click(playButton);

    expect(track).toHaveAttribute('data-paused', 'false');
    expect(screen.getByRole('button', { name: uzMessages.ticker.pause })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('marks duplicate items as aria-hidden with tabIndex -1 on duplicate links', () => {
    const { container } = renderTicker([
      {
        text: { uz: 'Kunlik darslar' },
        url: 'https://t.me/Nodirbek_Jalilov',
      },
    ]);

    const duplicates = container.querySelectorAll('.ticker-duplicate');
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]).toHaveAttribute('aria-hidden', 'true');

    const duplicateLink = duplicates[0]?.querySelector('a');
    expect(duplicateLink).not.toBeNull();
    expect(duplicateLink).toHaveAttribute('tabindex', '-1');
  });
});
