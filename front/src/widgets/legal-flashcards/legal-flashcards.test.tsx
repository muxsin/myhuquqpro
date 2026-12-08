import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LegalTerm } from '@/entities/legal-term';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LegalFlashcards } from './index';

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(() => '/legal-english'),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: usePathnameMock,
  };
});

const sampleTerms: readonly LegalTerm[] = [
  {
    id: 'le-1',
    en: 'Contract',
    translation: { uz: 'Shartnoma' },
    category: 'civil',
    example: 'They signed a contract.',
    position: 0,
  },
  {
    id: 'le-2',
    en: 'Statute',
    translation: { uz: 'Qonun' },
    category: 'constitutional',
    example: null,
    position: 1,
  },
];

function installSpeechMock() {
  const spoken: Array<{ text: string; lang: string; rate: number }> = [];
  const cancel = vi.fn();

  class MockUtterance {
    text: string;
    lang = '';
    rate = 1;
    voice: SpeechSynthesisVoice | null = null;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;

    constructor(text: string) {
      this.text = text;
    }
  }

  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      speak: vi.fn((u: MockUtterance) => {
        spoken.push({ text: u.text, lang: u.lang, rate: u.rate });
      }),
      cancel,
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: vi.fn(() => []),
    },
  });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: MockUtterance,
  });

  return { spoken, cancel };
}

describe('widgets/legal-flashcards', () => {
  beforeEach(() => {
    usePathnameMock.mockReturnValue('/legal-english');
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
  });

  it('flips on click, Enter, and Space; wraps prev/next; speaks en-US at 0.92', async () => {
    const user = userEvent.setup();
    const speech = installSpeechMock();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <LegalFlashcards terms={sampleTerms} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    const cardButton = screen.getByRole('button', { name: /Contract/i });
    expect(cardButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(cardButton);
    expect(cardButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Shartnoma')).toBeInTheDocument();

    cardButton.focus();
    await user.keyboard('{Enter}');
    expect(cardButton).toHaveAttribute('aria-pressed', 'false');

    await user.keyboard(' ');
    expect(cardButton).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: uzMessages.legalEnglish.pronounce }));
    expect(speech.spoken[0]).toEqual({
      text: 'Contract',
      lang: 'en-US',
      rate: 0.92,
    });

    await user.click(screen.getByRole('button', { name: uzMessages.legalEnglish.prevCard }));
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    expect(screen.getByText('Statute')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: uzMessages.legalEnglish.nextCard }));
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
  });

  it('shows unsupported note when speechSynthesis is absent', () => {
    Reflect.deleteProperty(window, 'speechSynthesis');

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <LegalFlashcards terms={sampleTerms} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.legalEnglish.speechUnsupported)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.legalEnglish.pronounce })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
