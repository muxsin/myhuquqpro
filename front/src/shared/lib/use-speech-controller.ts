'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname } from '@/shared/i18n';
import {
  createSpeechController,
  hasVoiceForLang,
  isSpeechSupported,
  type SpeakParagraphsOptions,
  type SpeakTextOptions,
  type SpeechController,
  type SpeechControllerOptions,
} from './speech';

function subscribeNoop(): () => void {
  return () => undefined;
}

function subscribeVoices(onStoreChange: () => void): () => void {
  if (!isSpeechSupported()) {
    return () => undefined;
  }
  const synth = window.speechSynthesis;
  if (typeof synth.addEventListener !== 'function') {
    return () => undefined;
  }
  synth.addEventListener('voiceschanged', onStoreChange);
  return () => {
    if (typeof synth.removeEventListener === 'function') {
      synth.removeEventListener('voiceschanged', onStoreChange);
    }
  };
}

function getSpeechSupportedSnapshot(): boolean {
  return isSpeechSupported();
}

function getHasUzVoiceSnapshot(): boolean {
  return hasVoiceForLang('uz');
}

function getServerTrueSnapshot(): boolean {
  return true;
}

export type UseSpeechControllerResult = SpeechController &
  Readonly<{
    speechSupported: boolean;
    hasUzVoice: boolean;
  }>;

export function useSpeechController(options?: SpeechControllerOptions): UseSpeechControllerResult {
  const pathname = usePathname();
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const speechSupported = useSyncExternalStore(
    subscribeNoop,
    getSpeechSupportedSnapshot,
    getServerTrueSnapshot,
  );
  const hasUzVoice = useSyncExternalStore(
    subscribeVoices,
    getHasUzVoiceSnapshot,
    getServerTrueSnapshot,
  );

  const controllerRef = useRef<SpeechController | null>(null);
  const prevPathnameRef = useRef(pathname);

  useEffect(() => {
    const controller = createSpeechController({
      onStatusChange: (status) => optionsRef.current?.onStatusChange?.(status),
      onParagraphChange: (index) => optionsRef.current?.onParagraphChange?.(index),
    });
    controllerRef.current = controller;

    return () => {
      controller.stop();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      controllerRef.current?.stop();
    }
  }, [pathname]);

  const speakParagraphs = useCallback(
    (paragraphs: readonly string[], speakOptions: SpeakParagraphsOptions) =>
      controllerRef.current?.speakParagraphs(paragraphs, speakOptions) ?? false,
    [],
  );

  const speakText = useCallback(
    (text: string, speakOptions: SpeakTextOptions) =>
      controllerRef.current?.speakText(text, speakOptions) ?? false,
    [],
  );

  const setRate = useCallback((rate: number) => {
    controllerRef.current?.setRate(rate);
  }, []);

  const pause = useCallback(() => {
    controllerRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    controllerRef.current?.resume();
  }, []);

  const stop = useCallback(() => {
    controllerRef.current?.stop();
  }, []);

  return {
    speakParagraphs,
    speakText,
    setRate,
    pause,
    resume,
    stop,
    speechSupported,
    hasUzVoice,
  };
}
