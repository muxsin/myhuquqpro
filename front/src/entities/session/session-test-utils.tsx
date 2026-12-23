import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import uzMessages from '@/shared/i18n/messages/uz.json';
import type { SessionUser } from './index';

export const sampleUser: SessionUser = {
  id: 'u-1',
  email: 'ali@example.uz',
  name: 'Ali Valiyev',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 120,
  xp: 250,
  rank: {
    key: 'stajyor',
    label: 'Stajyor',
    icon: 'notebook-pen',
    minXp: 200,
    nextMinXp: 500,
    nextLabel: 'Huquqshunos',
  },
  attemptsCount: 4,
  bestPercent: 85,
  bestGrade: 'A',
  level: null,
};

export function createTestWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  };
}
