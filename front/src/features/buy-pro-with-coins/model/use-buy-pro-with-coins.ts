'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { toast } from 'sonner';
import { sessionKeys } from '@/entities/session';
import { ApiError } from '@/shared/api';
import { PRO_COIN_PRICE } from '@/shared/config';
import { formatThinSpace } from '@/shared/lib';
import { buyProWithCoins, type BuyProWithCoinsResponse } from '../api/buy-pro-api';

function createRequestId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type UseBuyProWithCoinsOptions = {
  onPurchased?: ((result: BuyProWithCoinsResponse) => void) | undefined;
};

export function useBuyProWithCoins(options: UseBuyProWithCoinsOptions = {}) {
  const { onPurchased } = options;
  const queryClient = useQueryClient();
  const t = useTranslations('pro');
  const requestIdRef = useRef<string | null>(null);

  const mutation = useMutation({
    mutationFn: buyProWithCoins,
    onSuccess: async (data) => {
      requestIdRef.current = null;
      await queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
      toast.success(t('coinBuySuccess', { days: data.days }));
      onPurchased?.(data);
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) {
        toast.error(t('errors.generic'));
        return;
      }

      if (error.status === 0 || error.code === 'NETWORK_ERROR') {
        toast.error(t('errors.network'));
        return;
      }

      if (error.status === 401 || error.code === 'UNAUTHORIZED') {
        toast.error(t('errors.authRequired'));
        return;
      }

      if (error.status === 429 || error.code === 'RATE_LIMITED') {
        toast.error(t('errors.rateLimited'));
        return;
      }

      if (error.status === 409 || error.code === 'NOT_ENOUGH_COINS') {
        toast.error(t('errors.notEnoughCoins', { price: formatThinSpace(PRO_COIN_PRICE) }));
        return;
      }

      toast.error(t('errors.generic'));
    },
  });

  const buy = () => {
    const requestId = requestIdRef.current ?? createRequestId();
    requestIdRef.current = requestId;
    return mutation.mutateAsync({ requestId });
  };

  const resetAttempt = () => {
    if (!mutation.isPending) {
      requestIdRef.current = null;
    }
  };

  return {
    buy,
    resetAttempt,
    isPending: mutation.isPending,
  };
}
