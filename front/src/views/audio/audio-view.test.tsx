import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LecturesResponse } from '@/entities/lecture';
import type { ShopItem } from '@/entities/shop-item';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { AudioView } from './index';

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(() => '/audio'),
}));

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    usePathname: usePathnameMock,
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const sampleLectures: LecturesResponse = {
  items: [
    {
      topicId: 'konstitutsiya',
      topicName: { uz: 'Konstitutsiya' },
      sort: 1,
      paragraphs: [
        {
          position: 0,
          heading: { uz: 'Kirish' },
          body: { uz: 'Asosiy qoidalar.' },
        },
        {
          position: 1,
          heading: { uz: 'Tamoyillar' },
          body: { uz: 'Qonun ustuvorligi.' },
        },
      ],
    },
    {
      topicId: 'fuqarolik',
      topicName: { uz: 'Fuqarolik huquqi' },
      sort: 2,
      paragraphs: [
        {
          position: 0,
          heading: { uz: 'Bitimlar' },
          body: { uz: 'Shartnoma shartlari.' },
        },
      ],
    },
  ],
};

const sampleShopItem: ShopItem = {
  id: 'sp15',
  category: 'Audio',
  title: { uz: 'Audio kanalga obuna' },
  description: { uz: 'Barcha audio maʼruzalar' },
  priceUzs: 49_000,
  position: 15,
};

function installSpeechMock(voices: SpeechSynthesisVoice[] = []) {
  const spoken: Array<{ text: string; lang: string; rate: number }> = [];
  const cancel = vi.fn();
  const pause = vi.fn();
  const resume = vi.fn();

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
      pause,
      resume,
      getVoices: vi.fn(() => voices),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: MockUtterance,
  });

  return { spoken, cancel, pause, resume };
}

describe('views/audio', () => {
  beforeEach(() => {
    usePathnameMock.mockReturnValue('/audio');
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
    vi.unstubAllGlobals();
  });

  it('renders lecture cards immediately with Matni links, Telegram channel link, and speaks uz-UZ', async () => {
    const user = userEvent.setup();
    const speech = installSpeechMock([]);

    const client = new QueryClient();
    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <AudioView initialData={sampleLectures} audioChannelItem={sampleShopItem} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('01')).toBeInTheDocument();
    expect(screen.getByText('02')).toBeInTheDocument();
    expect(screen.getByText('Konstitutsiya')).toBeInTheDocument();
    expect(screen.getByText('Fuqarolik huquqi')).toBeInTheDocument();
    expect(screen.getAllByText(uzMessages.audio.freeSample)).toHaveLength(2);
    expect(screen.getByText(uzMessages.audio.noUzVoiceNotice)).toBeInTheDocument();

    const textLinks = screen.getAllByRole('link', { name: uzMessages.audio.readText });
    expect(textLinks[0]).toHaveAttribute('href', '/kurs/konstitutsiya');
    expect(textLinks[1]).toHaveAttribute('href', '/kurs/fuqarolik');

    const channelLink = screen.getByRole('link', {
      name: uzMessages.audio.telegramChannelAction,
    });
    expect(channelLink.getAttribute('href')).toContain('https://t.me/');
    expect(channelLink.getAttribute('href')).toContain('Audio');

    const listenButtons = screen.getAllByRole('button', { name: uzMessages.audio.listen });
    await user.click(listenButtons[0]!);

    expect(speech.spoken[0]).toEqual({
      text: 'Konstitutsiya',
      lang: 'uz-UZ',
      rate: 1.0,
    });
    expect(screen.getByText(uzMessages.audio.status.playing)).toBeInTheDocument();
  });

  it('cancels speech on route change and unmount', async () => {
    const user = userEvent.setup();
    const speech = installSpeechMock([
      { lang: 'uz-UZ', name: 'Uz' } as unknown as SpeechSynthesisVoice,
    ]);

    const client = new QueryClient();
    const { rerender, unmount } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <AudioView initialData={sampleLectures} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    await user.click(screen.getAllByRole('button', { name: uzMessages.audio.listen })[0]!);
    const cancelsBeforeRoute = speech.cancel.mock.calls.length;

    usePathnameMock.mockReturnValue('/testlar');
    rerender(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <AudioView initialData={sampleLectures} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    expect(speech.cancel.mock.calls.length).toBeGreaterThan(cancelsBeforeRoute);

    const cancelsBeforeUnmount = speech.cancel.mock.calls.length;
    unmount();
    expect(speech.cancel.mock.calls.length).toBeGreaterThan(cancelsBeforeUnmount);
  });
});
