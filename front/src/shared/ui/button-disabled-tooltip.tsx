'use client';

import type { ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

export type ButtonDisabledTooltipProps = Readonly<{
  reason: string;
  children: ReactNode;
}>;

export function ButtonDisabledTooltip({ reason, children }: ButtonDisabledTooltipProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}
