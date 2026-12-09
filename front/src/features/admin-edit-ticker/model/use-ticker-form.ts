'use client';

import { useState, type FormEvent } from 'react';
import type { TickerLineInput } from '../api/ticker-api';
import {
  TICKER_MAX_LINES,
  buildTickerLines,
  emptyLineDraft,
  type TickerLineDraft,
  type TickerLineErrors,
  type TickerLocale,
} from '../model/ticker-draft';
import { useTickerErrorMessage } from './use-ticker';

export type UseTickerFormOptions = {
  initial: TickerLineDraft[];
  save: (lines: TickerLineInput[]) => Promise<unknown>;
};

export function useTickerForm({ initial, save }: UseTickerFormOptions) {
  const errorMessage = useTickerErrorMessage();
  const [lines, setLines] = useState<TickerLineDraft[]>(initial);
  const [nextKey, setNextKey] = useState(initial.length);
  const [errors, setErrors] = useState<Record<number, TickerLineErrors>>({});
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [isPending, setIsPending] = useState(false);

  const clearError = (key: number, field: TickerLocale | 'url') => {
    setErrors((current) => {
      const lineErrors = { ...current[key] };
      delete lineErrors[field];
      return { ...current, [key]: lineErrors };
    });
    setFormError(undefined);
  };

  const setText = (key: number, locale: TickerLocale, value: string) => {
    setLines((current) =>
      current.map((line) =>
        line.key === key ? { ...line, text: { ...line.text, [locale]: value } } : line,
      ),
    );
    clearError(key, locale);
  };

  const setUrl = (key: number, value: string) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, url: value } : line)),
    );
    clearError(key, 'url');
  };

  const addLine = () => {
    if (lines.length >= TICKER_MAX_LINES) return;
    setLines((current) => [...current, emptyLineDraft(nextKey)]);
    setNextKey((current) => current + 1);
  };

  const removeLine = (key: number) => {
    setLines((current) =>
      current.length > 1 ? current.filter((line) => line.key !== key) : current,
    );
  };

  const moveLine = (index: number, direction: -1 | 1) => {
    setLines((current) => {
      const first = current[index];
      const second = current[index + direction];
      if (!first || !second) return current;
      const next = [...current];
      next[index] = second;
      next[index + direction] = first;
      return next;
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    setFormError(undefined);

    const result = buildTickerLines(lines);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }

    setIsPending(true);
    try {
      await save(result.lines);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setIsPending(false);
    }
  };

  return {
    lines,
    errors,
    formError,
    isPending,
    setText,
    setUrl,
    addLine,
    removeLine,
    moveLine,
    submit,
  };
}
