'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from './button';

export type MoveButtonsProps = {
  upLabel: string;
  downLabel: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  disabled?: boolean | undefined;
  onMove: (direction: -1 | 1) => void;
};

export function MoveButtons({
  upLabel,
  downLabel,
  canMoveUp,
  canMoveDown,
  disabled = false,
  onMove,
}: MoveButtonsProps) {
  return (
    <div className="inline-flex gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={upLabel}
        disabled={disabled || !canMoveUp}
        onClick={() => onMove(-1)}
      >
        <ArrowUp className="size-4.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={downLabel}
        disabled={disabled || !canMoveDown}
        onClick={() => onMove(1)}
      >
        <ArrowDown className="size-4.5" aria-hidden="true" />
      </Button>
    </div>
  );
}
