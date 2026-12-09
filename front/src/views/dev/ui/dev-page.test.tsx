import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEV_FRAME_TIMEOUT_MS, DEV_FRAME_URL, OWNER_NAME, OWNER_SITE_URL } from '@/shared/config';
import enMessages from '@/shared/i18n/messages/en.json';
import ruMessages from '@/shared/i18n/messages/ru.json';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { DevPage } from './dev-page';

function renderDevPage(locale: 'uz' | 'ru' | 'en') {
  const messages = locale === 'ru' ? ruMessages : locale === 'en' ? enMessages : uzMessages;

  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <DevPage />
    </NextIntlClientProvider>,
  );
}

describe('DevPage', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders OwnerBar links, DevFrame attributes, and hides loading skeleton on iframe load in uz', () => {
    renderDevPage('uz');

    const header = screen.getByRole('banner', { name: uzMessages.dev.barLabel });
    expect(
      within(header).getByRole('heading', {
        level: 1,
        name: `${OWNER_NAME} · ${uzMessages.dev.role}`,
      }),
    ).toBeInTheDocument();

    const ownerLink = within(header).getByRole('link', {
      name: uzMessages.dev.ownerSiteLabel,
    });
    expect(ownerLink).toHaveAttribute('href', OWNER_SITE_URL);
    expect(ownerLink).toHaveAttribute('target', '_blank');
    expect(ownerLink).toHaveAttribute('rel', 'noopener noreferrer');

    const openTabLink = within(header).getByRole('link', {
      name: uzMessages.dev.openNewTab,
    });
    expect(openTabLink).toHaveAttribute('href', DEV_FRAME_URL);
    expect(openTabLink).toHaveAttribute('target', '_blank');
    expect(openTabLink).toHaveAttribute('rel', 'noopener noreferrer');

    const iframe = screen.getByTitle(uzMessages.dev.frameTitle);
    expect(iframe).toHaveAttribute('src', DEV_FRAME_URL);
    expect(iframe).toHaveAttribute('referrerPolicy', 'strict-origin-when-cross-origin');
    expect(iframe).toHaveAttribute(
      'sandbox',
      'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms',
    );

    expect(screen.getByRole('status', { name: uzMessages.dev.loadingLabel })).toBeInTheDocument();

    fireEvent.load(iframe);

    expect(
      screen.queryByRole('status', { name: uzMessages.dev.loadingLabel }),
    ).not.toBeInTheDocument();
    expect(screen.getByTitle(uzMessages.dev.frameTitle)).toBeInTheDocument();
  });

  it('shows fallback card and unmounts iframe when 10 s timeout elapses without load', () => {
    vi.useFakeTimers();
    renderDevPage('uz');

    expect(screen.getByTitle(uzMessages.dev.frameTitle)).toBeInTheDocument();
    expect(screen.getByRole('status', { name: uzMessages.dev.loadingLabel })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(DEV_FRAME_TIMEOUT_MS);
    });

    expect(screen.queryByTitle(uzMessages.dev.frameTitle)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('status', { name: uzMessages.dev.loadingLabel }),
    ).not.toBeInTheDocument();

    const main = screen.getByRole('main');
    expect(within(main).getByText(uzMessages.dev.fallbackTitle)).toBeInTheDocument();
    expect(within(main).getByText(uzMessages.dev.fallbackDescription)).toBeInTheDocument();

    const fallbackLink = within(main).getByRole('link', {
      name: uzMessages.dev.fallbackAction,
    });
    expect(fallbackLink).toHaveAttribute('href', DEV_FRAME_URL);
    expect(fallbackLink).toHaveAttribute('target', '_blank');
    expect(fallbackLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders Russian and English translations', () => {
    const { rerender } = renderDevPage('ru');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: `${OWNER_NAME} · ${ruMessages.dev.role}`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: ruMessages.dev.openNewTab })).toHaveAttribute(
      'href',
      DEV_FRAME_URL,
    );
    expect(screen.getByRole('status', { name: ruMessages.dev.loadingLabel })).toBeInTheDocument();

    rerender(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <DevPage />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: `${OWNER_NAME} · ${enMessages.dev.role}`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: enMessages.dev.openNewTab })).toHaveAttribute(
      'href',
      DEV_FRAME_URL,
    );
    expect(screen.getByRole('status', { name: enMessages.dev.loadingLabel })).toBeInTheDocument();
  });
});
