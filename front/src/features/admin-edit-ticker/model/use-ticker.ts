'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { getApiErrorKind } from '@/shared/api';
import { toast } from '@/shared/ui';
import { getTicker, putTicker, resetTicker, type Ticker } from '../api/ticker-api';
import { tickerKeys } from './query-keys';

export function useTickerErrorMessage(): (error: unknown) => string {
  const t = useTranslations('admin.ticker.errors');

  return (error) => {
    const kind = getApiErrorKind(error);
    if (kind === 'validation') return t('validation');
    if (kind === 'forbidden') return t('forbidden');
    if (kind === 'network') return t('network');
    return t('generic');
  };
}

export function useTicker() {
  const t = useTranslations('admin.ticker');
  const queryClient = useQueryClient();
  const errorMessage = useTickerErrorMessage();

  const query = useQuery<Ticker>({
    queryKey: tickerKeys.all,
    queryFn: ({ signal }) => getTicker(signal),
  });

  const save = useMutation({
    mutationFn: putTicker,
    onSuccess: (ticker) => {
      toast.success(t('saved'));
      queryClient.setQueryData<Ticker>(tickerKeys.all, ticker);
    },
  });

  const reset = useMutation({
    mutationFn: resetTicker,
    onSuccess: (ticker) => {
      toast.success(t('reset.done'));
      queryClient.setQueryData<Ticker>(tickerKeys.all, ticker);
    },
    onError: (error) => {
      toast.error(errorMessage(error));
    },
  });

  return { query, save, reset };
}
