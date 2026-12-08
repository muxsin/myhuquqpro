export type SpeechStatus = 'idle' | 'playing' | 'paused' | 'ended' | 'stopped';

export type SpeechControllerOptions = Readonly<{
  onStatusChange?: ((status: SpeechStatus) => void) | undefined;
  onParagraphChange?: ((index: number) => void) | undefined;
}>;

export type SpeakParagraphsOptions = Readonly<{
  lang: string;
  rate: number;
  startParagraphIndex?: number | undefined;
}>;

export type SpeakTextOptions = Readonly<{
  lang: string;
  rate: number;
}>;

export type SpeechController = Readonly<{
  speakParagraphs: (paragraphs: readonly string[], options: SpeakParagraphsOptions) => boolean;
  speakText: (text: string, options: SpeakTextOptions) => boolean;
  setRate: (rate: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}>;

const DEFAULT_MAX_CHUNK_CHARS = 200;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function' &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

function splitLongSentenceByWords(sentence: string, maxChars: number): string[] {
  const words = sentence.split(/\s+/u).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        chunks.push(word.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        chunks.push(current);
      }
      current = word;
    }
  }

  if (current) {
    chunks.push(current);
  }
  return chunks;
}

export function splitTextIntoChunks(text: string, maxChars = DEFAULT_MAX_CHUNK_CHARS): string[] {
  const limit = Math.max(1, Math.floor(maxChars));
  const cleaned = text.trim().replace(/\s+/gu, ' ');
  if (!cleaned) {
    return [];
  }

  const sentences = cleaned.split(/(?<=[.!?…])\s+/u);
  const chunks: string[] = [];

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed.length <= limit) {
      chunks.push(trimmed);
    } else {
      chunks.push(...splitLongSentenceByWords(trimmed, limit));
    }
  }

  return chunks;
}

export function pickVoiceForLang(
  voices: readonly SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice | null {
  const target = lang.trim().toLowerCase();
  if (!target || voices.length === 0) {
    return null;
  }

  const exact = voices.find((voice) => voice.lang.trim().toLowerCase() === target);
  if (exact) {
    return exact;
  }

  const prefix = target.split(/[-_]/u)[0] ?? target;
  return (
    voices.find((voice) => {
      const voiceLang = voice.lang.trim().toLowerCase();
      return (
        voiceLang === prefix ||
        voiceLang.startsWith(`${prefix}-`) ||
        voiceLang.startsWith(`${prefix}_`)
      );
    }) ?? null
  );
}

export function hasVoiceForLang(lang: string): boolean {
  if (!isSpeechSupported() || typeof window.speechSynthesis.getVoices !== 'function') {
    return false;
  }
  return pickVoiceForLang(window.speechSynthesis.getVoices(), lang) !== null;
}

type QueuedParagraph = Readonly<{
  index: number;
  chunks: readonly string[];
}>;

export function createSpeechController(options?: SpeechControllerOptions): SpeechController {
  let runId = 0;
  let status: SpeechStatus = 'idle';
  let activeParagraphs: QueuedParagraph[] = [];
  let activeParagraphPos = 0;
  let activeChunkPos = 0;
  let currentLang = 'uz-UZ';
  let currentRate = 1;

  function updateStatus(next: SpeechStatus) {
    status = next;
    options?.onStatusChange?.(next);
  }

  function speakCurrentChunk(myRunId: number) {
    if (myRunId !== runId || !isSpeechSupported()) {
      return;
    }

    const paragraph = activeParagraphs[activeParagraphPos];
    if (!paragraph) {
      updateStatus('ended');
      return;
    }

    const chunk = paragraph.chunks[activeChunkPos];
    if (!chunk) {
      startFromParagraphPos(activeParagraphPos + 1, myRunId);
      return;
    }

    const utterance = new window.SpeechSynthesisUtterance(chunk);
    utterance.lang = currentLang;
    utterance.rate = currentRate;

    if (typeof window.speechSynthesis.getVoices === 'function') {
      const voice = pickVoiceForLang(window.speechSynthesis.getVoices(), currentLang);
      if (voice) {
        utterance.voice = voice;
      }
    }

    utterance.onend = () => {
      if (myRunId !== runId) {
        return;
      }
      activeChunkPos += 1;
      if (activeChunkPos < paragraph.chunks.length) {
        speakCurrentChunk(myRunId);
      } else {
        startFromParagraphPos(activeParagraphPos + 1, myRunId);
      }
    };

    utterance.onerror = () => {
      if (myRunId !== runId) {
        return;
      }
      runId += 1;
      updateStatus('stopped');
    };

    window.speechSynthesis.speak(utterance);
  }

  function startFromParagraphPos(pos: number, myRunId: number) {
    if (myRunId !== runId) {
      return;
    }

    if (pos >= activeParagraphs.length) {
      activeParagraphs = [];
      activeParagraphPos = 0;
      activeChunkPos = 0;
      updateStatus('ended');
      return;
    }

    activeParagraphPos = pos;
    activeChunkPos = 0;
    const current = activeParagraphs[activeParagraphPos];
    if (!current) {
      updateStatus('ended');
      return;
    }
    options?.onParagraphChange?.(current.index);
    speakCurrentChunk(myRunId);
  }

  return {
    speakParagraphs(paragraphs, { lang, rate, startParagraphIndex = 0 }) {
      if (!isSpeechSupported()) {
        return false;
      }

      const startIndex = Math.max(0, startParagraphIndex);
      const queued: QueuedParagraph[] = [];
      for (let index = startIndex; index < paragraphs.length; index += 1) {
        const chunks = splitTextIntoChunks(paragraphs[index] ?? '');
        if (chunks.length > 0) {
          queued.push({ index, chunks });
        }
      }

      runId += 1;
      const myRunId = runId;
      window.speechSynthesis.cancel();

      currentLang = lang;
      currentRate = rate;
      activeParagraphs = queued;
      activeParagraphPos = 0;
      activeChunkPos = 0;

      if (queued.length === 0) {
        updateStatus('ended');
        return false;
      }

      updateStatus('playing');
      startFromParagraphPos(0, myRunId);
      return true;
    },

    speakText(text, { lang, rate }) {
      return this.speakParagraphs([text], { lang, rate, startParagraphIndex: 0 });
    },

    setRate(rate) {
      currentRate = rate;
      if ((status !== 'playing' && status !== 'paused') || !isSpeechSupported()) {
        return;
      }
      if (!activeParagraphs[activeParagraphPos]) {
        return;
      }

      runId += 1;
      const myRunId = runId;
      window.speechSynthesis.cancel();
      updateStatus('playing');
      startFromParagraphPos(activeParagraphPos, myRunId);
    },

    pause() {
      if (status !== 'playing' || !isSpeechSupported()) {
        return;
      }
      window.speechSynthesis.pause();
      updateStatus('paused');
    },

    resume() {
      if (status !== 'paused' || !isSpeechSupported()) {
        return;
      }
      window.speechSynthesis.resume();
      updateStatus('playing');
    },

    stop() {
      runId += 1;
      activeParagraphs = [];
      activeParagraphPos = 0;
      activeChunkPos = 0;
      if (isSpeechSupported()) {
        window.speechSynthesis.cancel();
      }
      updateStatus('stopped');
    },
  };
}
