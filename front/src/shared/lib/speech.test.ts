import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSpeechController,
  hasVoiceForLang,
  isSpeechSupported,
  pickVoiceForLang,
  splitTextIntoChunks,
  type SpeechStatus,
} from './speech';

type FakeUtterance = {
  text: string;
  lang: string;
  rate: number;
  voice: SpeechSynthesisVoice | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function installSpeechMock(voices: SpeechSynthesisVoice[] = []) {
  const utterances: FakeUtterance[] = [];
  const speak = vi.fn((utterance: FakeUtterance) => {
    utterances.push(utterance);
  });
  const cancel = vi.fn();
  const pause = vi.fn();
  const resume = vi.fn();
  const getVoices = vi.fn(() => voices);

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
    value: { speak, cancel, pause, resume, getVoices },
  });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: MockUtterance,
  });

  return { utterances, speak, cancel, pause, resume, getVoices };
}

describe('shared/lib/speech', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
  });

  it('detects speech synthesis support', () => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    expect(isSpeechSupported()).toBe(false);

    installSpeechMock();
    expect(isSpeechSupported()).toBe(true);
  });

  it('splits text into sentences and words <= maxChars', () => {
    expect(splitTextIntoChunks('   ')).toEqual([]);
    expect(splitTextIntoChunks('Birinchi gap. Ikkinchi gap!')).toEqual([
      'Birinchi gap.',
      'Ikkinchi gap!',
    ]);

    const longSentence = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    const chunks = splitTextIntoChunks(longSentence, 200);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(200);
    }

    const megaWord = 'a'.repeat(450);
    expect(splitTextIntoChunks(megaWord, 200).map((c) => c.length)).toEqual([200, 200, 50]);
  });

  it('picks exact or prefix-matched voice for a language', () => {
    const voices = [
      { lang: 'ru-RU', name: 'Ru' },
      { lang: 'en-GB', name: 'EnGb' },
      { lang: 'en-US', name: 'EnUs' },
      { lang: 'uz-UZ', name: 'Uz' },
    ] as unknown as SpeechSynthesisVoice[];

    expect(pickVoiceForLang(voices, 'en-US')?.name).toBe('EnUs');
    expect(pickVoiceForLang(voices, 'en-AU')?.name).toBe('EnGb');
    expect(pickVoiceForLang(voices, 'uz-UZ')?.name).toBe('Uz');
    expect(pickVoiceForLang(voices, 'de-DE')).toBeNull();

    installSpeechMock(voices);
    expect(hasVoiceForLang('uz-UZ')).toBe(true);
    expect(hasVoiceForLang('fr-FR')).toBe(false);
  });

  it('plays paragraphs sequentially, updates status, pauses/resumes, and stops cleanly', () => {
    const mock = installSpeechMock([
      { lang: 'uz-UZ', name: 'UzVoice' } as unknown as SpeechSynthesisVoice,
    ]);
    const statuses: SpeechStatus[] = [];
    const paragraphIndices: number[] = [];

    const controller = createSpeechController({
      onStatusChange: (s) => statuses.push(s),
      onParagraphChange: (i) => paragraphIndices.push(i),
    });

    const started = controller.speakParagraphs(['Birinchi matn.', '   ', 'Ikkinchi matn.'], {
      lang: 'uz-UZ',
      rate: 1.0,
    });
    expect(started).toBe(true);
    expect(statuses).toEqual(['playing']);
    expect(paragraphIndices).toEqual([0]);
    expect(mock.utterances).toHaveLength(1);
    expect(mock.utterances[0]?.voice?.name).toBe('UzVoice');

    controller.pause();
    expect(mock.pause).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['playing', 'paused']);

    controller.resume();
    expect(mock.resume).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['playing', 'paused', 'playing']);

    mock.utterances[0]?.onend?.();
    expect(paragraphIndices).toEqual([0, 2]);
    expect(mock.utterances).toHaveLength(2);

    mock.utterances[1]?.onend?.();
    expect(statuses).toEqual(['playing', 'paused', 'playing', 'ended']);
  });

  it('restarts current paragraph when rate changes during playing or paused', () => {
    const mock = installSpeechMock();
    const statuses: SpeechStatus[] = [];
    const paragraphIndices: number[] = [];

    const controller = createSpeechController({
      onStatusChange: (s) => statuses.push(s),
      onParagraphChange: (i) => paragraphIndices.push(i),
    });

    controller.speakParagraphs(['Birinchi.', 'Ikkinchi.'], { lang: 'uz-UZ', rate: 1.0 });
    mock.utterances[0]?.onend?.();
    expect(paragraphIndices).toEqual([0, 1]);

    controller.pause();
    controller.setRate(1.4);

    expect(mock.cancel).toHaveBeenCalledTimes(2);
    expect(mock.utterances[2]?.rate).toBe(1.4);
    expect(mock.utterances[2]?.text).toBe('Ikkinchi.');
    expect(statuses[statuses.length - 1]).toBe('playing');
  });

  it('ignores stale onend and onerror callbacks after cancel/stop via runId', () => {
    const mock = installSpeechMock();
    const statuses: SpeechStatus[] = [];
    const paragraphIndices: number[] = [];

    const controller = createSpeechController({
      onStatusChange: (s) => statuses.push(s),
      onParagraphChange: (i) => paragraphIndices.push(i),
    });

    controller.speakParagraphs(['Birinchi.', 'Ikkinchi.'], { lang: 'en-US', rate: 0.92 });
    const staleUtterance = mock.utterances[0]!;

    controller.stop();
    expect(statuses).toEqual(['playing', 'stopped']);

    staleUtterance.onend?.();
    staleUtterance.onerror?.();
    expect(statuses).toEqual(['playing', 'stopped']);
    expect(paragraphIndices).toEqual([0]);
    expect(mock.utterances).toHaveLength(1);
  });

  it('supports speakText and startParagraphIndex', () => {
    const mock = installSpeechMock();
    const paragraphIndices: number[] = [];
    const controller = createSpeechController({
      onParagraphChange: (i) => paragraphIndices.push(i),
    });

    controller.speakText('Contract law', { lang: 'en-US', rate: 0.92 });
    expect(mock.utterances[0]?.text).toBe('Contract law');
    expect(mock.utterances[0]?.lang).toBe('en-US');
    expect(mock.utterances[0]?.rate).toBe(0.92);
    expect(paragraphIndices).toEqual([0]);

    controller.speakParagraphs(['Zero', 'One', 'Two'], {
      lang: 'uz-UZ',
      rate: 1.2,
      startParagraphIndex: 1,
    });
    expect(mock.utterances[1]?.text).toBe('One');
    expect(paragraphIndices).toEqual([0, 1]);
  });
});
