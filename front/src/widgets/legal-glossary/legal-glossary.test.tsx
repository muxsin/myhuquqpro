import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LegalTerm } from '@/entities/legal-term';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { LegalGlossary } from './index';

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
    en: 'Jurisdiction',
    translation: { uz: 'Yurisdiksiya' },
    category: 'court',
    example: null,
    position: 0,
  },
  {
    id: 'le-2',
    en: 'Contract',
    translation: { uz: 'Shartnoma' },
    category: 'civil',
    example: 'Valid contract.',
    position: 1,
  },
];

function installSpeechMock() {
  const spoken: Array<{ text: string; lang: string; rate: number }> = [];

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
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: vi.fn(() => []),
    },
  });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: MockUtterance,
  });

  return { spoken };
}

describe('widgets/legal-glossary', () => {
  beforeEach(() => {
    usePathnameMock.mockReturnValue('/legal-english');
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
  });

  it('filters over en, translation, and category; renders term anchors and pronounces en-US', async () => {
    const user = userEvent.setup();
    const speech = installSpeechMock();

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <LegalGlossary terms={sampleTerms} />
      </NextIntlClientProvider>,
    );

    expect(document.getElementById('le-1')).not.toBeNull();
    expect(document.getElementById('le-2')).not.toBeNull();

    await user.click(
      screen.getByRole('button', {
        name: `${uzMessages.legalEnglish.pronounce}: Contract`,
      }),
    );
    expect(speech.spoken[0]).toEqual({
      text: 'Contract',
      lang: 'en-US',
      rate: 0.92,
    });

    const search = screen.getByRole('searchbox', { name: uzMessages.legalEnglish.searchLabel });
    await user.type(search, 'civil');
    expect(screen.getByText('Contract')).toBeInTheDocument();
    expect(screen.queryByText('Jurisdiction')).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'Yurisdiksiya');
    expect(screen.getByText('Jurisdiction')).toBeInTheDocument();
    expect(screen.queryByText('Contract')).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'unknown');
    expect(screen.getByText(uzMessages.legalEnglish.noMatch)).toBeInTheDocument();
  });
});
