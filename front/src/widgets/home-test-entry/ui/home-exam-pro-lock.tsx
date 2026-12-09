'use client';

import { useTranslations } from 'next-intl';
import { ProLock } from '@/entities/user';
import { ProOffer } from '@/features/redeem-pro-code';

export type HomeExamProLockProps = Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRedeemed: () => void;
}>;

export function HomeExamProLock({ open, onOpenChange, onRedeemed }: HomeExamProLockProps) {
  const tEntry = useTranslations('homeTestEntry');

  return (
    <ProLock
      reason={tEntry('examProReason')}
      open={open}
      onOpenChange={onOpenChange}
      offerContent={<ProOffer onRedeemed={onRedeemed} />}
    />
  );
}
