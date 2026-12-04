import { cva, type VariantProps } from 'class-variance-authority';
import { Coins } from 'lucide-react';
import { cn, formatThinSpace } from '@/shared/lib';

export const coinBalanceVariants = cva(
  'inline-flex shrink-0 items-center gap-1.5 rounded-pill font-semibold whitespace-nowrap tabular-nums',
  {
    variants: {
      variant: {
        neutral: 'bg-secondary text-secondary-foreground',
        soft: 'bg-warning-soft text-warning-soft-foreground',
      },
      size: {
        sm: 'px-2 py-0.5 text-label-m',
        default: 'px-2.5 py-1 text-body2-m',
      },
    },
    defaultVariants: {
      variant: 'neutral',
      size: 'default',
    },
  },
);

export type CoinBalanceProps = Readonly<
  VariantProps<typeof coinBalanceVariants> & {
    coins: number;
    label?: string | undefined;
    className?: string | undefined;
  }
>;

export function CoinBalance({ coins, label, variant, size, className }: CoinBalanceProps) {
  return (
    <span aria-label={label} className={cn(coinBalanceVariants({ variant, size }), className)}>
      <Coins className="size-4 shrink-0 text-warning" aria-hidden="true" />
      <span>{formatThinSpace(coins)}</span>
    </span>
  );
}
