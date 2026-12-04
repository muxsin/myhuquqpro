'use client';

import { cn } from '@/shared/lib';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

const LINE_CLAMP_CLASS: Record<1 | 2 | 3, string> = {
  1: 'truncate',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
};

export type TruncatedTextProps = {
  text: string;
  lines?: 1 | 2 | 3 | undefined;
  showTooltip?: boolean | undefined;
  className?: string | undefined;
};

export function TruncatedText({
  text,
  lines = 1,
  showTooltip = true,
  className,
}: TruncatedTextProps) {
  const content = <span className={cn('block', LINE_CLAMP_CLASS[lines], className)}>{text}</span>;

  if (!showTooltip) {
    return content;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{content}</TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}
