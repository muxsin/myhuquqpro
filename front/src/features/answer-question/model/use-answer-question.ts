'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  attemptKeys,
  submitAttemptAnswer,
  type AttemptAnswer,
  type AttemptItemView,
  type AttemptView,
} from '@/entities/attempt';
import { ApiError } from '@/shared/api';

const KEY_TO_INDEX: Readonly<Record<string, number>> = {
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  a: 0,
  b: 1,
  c: 2,
  d: 3,
};

function readInitialOpenText(item: AttemptItemView): string {
  if (item.answer && 'text' in item.answer) {
    return item.answer.text;
  }
  return '';
}

function isEditableElement(node: EventTarget | null): boolean {
  if (!(node instanceof HTMLElement)) {
    return false;
  }
  if (node.isContentEditable) {
    return true;
  }
  return (
    node instanceof HTMLInputElement ||
    node instanceof HTMLTextAreaElement ||
    node instanceof HTMLSelectElement
  );
}

export type UseAnswerQuestionOptions = {
  attemptId: string;
  mode: 'practice' | 'exam';
  item: AttemptItemView;
  disabled?: boolean | undefined;
  onNext?: (() => void) | undefined;
};

export function useAnswerQuestion({
  attemptId,
  mode,
  item,
  disabled = false,
  onNext,
}: UseAnswerQuestionOptions) {
  const queryClient = useQueryClient();
  const t = useTranslations('practice');

  const [syncedKey, setSyncedKey] = useState(`${item.position}:${item.questionId}`);
  const [openText, setOpenText] = useState(() => readInitialOpenText(item));
  const [pendingSubmission, setPendingSubmission] = useState<{
    answer: AttemptAnswer | null;
  } | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const currentKey = `${item.position}:${item.questionId}`;
  if (currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    setOpenText(readInitialOpenText(item));
    setPendingSubmission(null);
    setNetworkError(null);
    setActionError(null);
  }

  const mutation = useMutation({
    mutationFn: (vars: { position: number; answer: AttemptAnswer | null }) =>
      submitAttemptAnswer(attemptId, vars),
    onSuccess: (result, variables) => {
      queryClient.setQueryData<AttemptView | undefined>(attemptKeys.detail(attemptId), (prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          items: prev.items.map((entry) => {
            if (entry.position !== variables.position) {
              return entry;
            }
            if ('isCorrect' in result) {
              return {
                ...entry,
                answer: variables.answer,
                answeredAt: result.answeredAt,
                isCorrect: result.isCorrect,
                correctIndex: result.correctIndex,
                displayAnswer: result.displayAnswer,
                explanation: result.explanation,
              };
            }
            return {
              ...entry,
              answer: variables.answer,
              answeredAt: result.answeredAt,
            };
          }),
        };
      });
      if (variables.answer === null && item.type === 'open') {
        setOpenText('');
      }
      setPendingSubmission(null);
      setNetworkError(null);
      setActionError(null);
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 0 || error.code === 'NETWORK_ERROR')) {
        setNetworkError(t('errors.networkAnswer'));
        setActionError(null);
        return;
      }
      setPendingSubmission(null);
      setNetworkError(null);
      if (error instanceof ApiError && error.status === 409) {
        setActionError(t('errors.conflictExpired'));
        return;
      }
      if (error instanceof ApiError && error.status === 429) {
        setActionError(t('errors.rateLimited'));
        return;
      }
      setActionError(t('errors.actionFailed'));
    },
  });

  const isLocked = disabled || (mode === 'practice' && Boolean(item.answeredAt));
  const effectiveAnswer = pendingSubmission ? pendingSubmission.answer : item.answer;
  const selectedIndex =
    effectiveAnswer && 'selectedIndex' in effectiveAnswer ? effectiveAnswer.selectedIndex : null;

  const submitAnswer = useCallback(
    (answer: AttemptAnswer | null) => {
      if (isLocked || mutation.isPending) {
        return;
      }
      setPendingSubmission({ answer });
      setNetworkError(null);
      setActionError(null);
      mutation.mutate({ position: item.position, answer });
    },
    [isLocked, item.position, mutation],
  );

  const selectMcqOption = useCallback(
    (index: number) => {
      if (mode === 'exam' && selectedIndex === index) {
        submitAnswer(null);
        return;
      }
      submitAnswer({ selectedIndex: index });
    },
    [mode, selectedIndex, submitAnswer],
  );

  const clearAnswer = useCallback(() => {
    if (mode !== 'exam' || effectiveAnswer === null) {
      return;
    }
    submitAnswer(null);
  }, [effectiveAnswer, mode, submitAnswer]);

  const submitOpenAnswer = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = openText.trim();
      if (!trimmed) {
        if (mode === 'exam' && effectiveAnswer !== null) {
          submitAnswer(null);
        }
        return;
      }
      submitAnswer({ text: trimmed });
    },
    [effectiveAnswer, mode, openText, submitAnswer],
  );

  const retry = useCallback(() => {
    if (!pendingSubmission || mutation.isPending) {
      return;
    }
    setNetworkError(null);
    setActionError(null);
    mutation.mutate({ position: item.position, answer: pendingSubmission.answer });
  }, [item.position, mutation, pendingSubmission]);

  const latestRef = useRef({
    item,
    mode,
    isLocked,
    isPending: mutation.isPending,
    selectMcqOption,
    onNext,
  });

  useEffect(() => {
    latestRef.current = {
      item,
      mode,
      isLocked,
      isPending: mutation.isPending,
      selectMcqOption,
      onNext,
    };
  }, [isLocked, item, mode, mutation.isPending, onNext, selectMcqOption]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }

      const current = latestRef.current;
      if (current.isPending) {
        return;
      }

      const normalizedKey = event.key.toLowerCase();
      const optionIndex = KEY_TO_INDEX[normalizedKey];
      if (
        optionIndex !== undefined &&
        current.item.type === 'mcq' &&
        current.item.options &&
        optionIndex < current.item.options.length &&
        !current.isLocked
      ) {
        event.preventDefault();
        current.selectMcqOption(optionIndex);
        return;
      }

      if (event.key === 'Enter' && current.item.answeredAt && current.onNext) {
        if (
          event.target instanceof HTMLButtonElement ||
          event.target instanceof HTMLAnchorElement
        ) {
          return;
        }
        event.preventDefault();
        current.onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return {
    openText,
    setOpenText,
    selectedIndex,
    pendingAnswer: pendingSubmission?.answer ?? null,
    networkError,
    actionError,
    isLocked,
    isPending: mutation.isPending,
    selectMcqOption,
    clearAnswer,
    submitOpenAnswer,
    retry,
  };
}
