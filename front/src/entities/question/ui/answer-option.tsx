'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Check, X } from 'lucide-react';
import { cn } from '@/shared/lib';

export const answerOptionVariants = cva(
  [
    'flex min-h-12 w-full items-center gap-3 rounded-control border px-4 py-3 text-left text-body2-m',
    'transition-colors duration-200 ease-out select-none',
    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
    'disabled:cursor-not-allowed',
  ],
  {
    variants: {
      state: {
        idle: 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary-soft/50',
        selected: 'border-primary bg-primary-soft text-primary-soft-foreground',
        correct: 'border-success bg-success-soft text-success-soft-foreground',
        wrong: 'border-destructive bg-destructive-soft text-destructive-soft-foreground',
        disabled: 'border-border bg-secondary text-muted-foreground opacity-60',
      },
    },
    defaultVariants: {
      state: 'idle',
    },
  },
);

const answerLetterVariants = cva(
  'inline-flex size-7 shrink-0 items-center justify-center rounded-md text-label-m font-semibold',
  {
    variants: {
      state: {
        idle: 'bg-secondary text-foreground',
        selected: 'bg-primary text-primary-foreground',
        correct: 'bg-success text-success-foreground',
        wrong: 'bg-destructive text-destructive-foreground',
        disabled: 'bg-card text-muted-foreground',
      },
    },
    defaultVariants: {
      state: 'idle',
    },
  },
);

export type AnswerOptionState = NonNullable<VariantProps<typeof answerOptionVariants>['state']>;

export type AnswerOptionProps = Readonly<{
  letter: string;
  text: string;
  state?: AnswerOptionState | undefined;
  keyboardHint?: string | undefined;
  disabled?: boolean | undefined;
  onClick?: (() => void) | undefined;
  className?: string | undefined;
}>;

export function AnswerOption({
  letter,
  text,
  state = 'idle',
  keyboardHint,
  disabled = false,
  onClick,
  className,
}: AnswerOptionProps) {
  const isDisabled = disabled || state === 'disabled';

  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-pressed={state === 'selected'}
      data-state={state}
      onClick={onClick}
      className={cn(answerOptionVariants({ state }), className)}
    >
      <span className={answerLetterVariants({ state })} aria-hidden="true">
        {letter}
      </span>
      <span className="min-w-0 flex-1 leading-snug">{text}</span>
      {state === 'correct' ? (
        <Check className="size-4.5 shrink-0 text-success" aria-hidden="true" />
      ) : state === 'wrong' ? (
        <X className="size-4.5 shrink-0 text-destructive" aria-hidden="true" />
      ) : keyboardHint ? (
        <kbd className="hidden rounded-sm border border-border bg-secondary px-1.5 py-0.5 text-caption text-muted-foreground sm:inline-flex">
          {keyboardHint}
        </kbd>
      ) : null}
    </button>
  );
}
