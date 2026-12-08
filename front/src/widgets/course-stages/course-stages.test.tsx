import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { attemptKeys, type AttemptView } from '@/entities/attempt';
import { sessionKeys, type SessionUser } from '@/entities/session';
import type * as I18nModule from '@/shared/i18n';
import uzMessages from '@/shared/i18n/messages/uz.json';
import { CourseStages } from './index';

vi.mock('@/shared/i18n', async () => {
  const actual = await vi.importActual<typeof I18nModule>('@/shared/i18n');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  };
});

const baseUser: SessionUser = {
  id: 'u-1',
  email: 'user@myhuquqpro.uz',
  name: 'Ali Valiyev',
  role: 'user',
  isOwner: false,
  locale: 'uz',
  proUntil: null,
  coins: 0,
  xp: 0,
  rank: {
    key: 'talaba',
    label: 'Talaba',
    icon: 'book-open',
    minXp: 0,
    nextMinXp: 200,
    nextLabel: 'Stajyor',
  },
  attemptsCount: 0,
  bestPercent: null,
  bestGrade: null,
};

const activeS2Attempt: AttemptView = {
  id: 'att-s2-1',
  kind: 'course_s2',
  mode: 'practice',
  source: null,
  retryOf: null,
  topicId: 'constitution',
  timerMinutes: null,
  status: 'active',
  serverNow: '2026-12-08T08:00:00.000Z',
  startedAt: '2026-12-08T08:00:00.000Z',
  deadlineAt: null,
  finishedAt: null,
  questionCount: 15,
  correctCount: 0,
  percent: null,
  grade: null,
  coinsAwarded: 0,
  xpAwarded: 0,
  items: [],
};

describe('widgets/course-stages', () => {
  it('shows sign-in prompts for guests and lock reasons when stage 2/3 are locked', () => {
    const guestClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    guestClient.setQueryData(sessionKeys.me(), null);

    const { unmount } = render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={guestClient}>
          <CourseStages
            topicId="constitution"
            progress={{
              readAt: null,
              s2Best: null,
              s2PassedAt: null,
              s3Best: null,
              s3PassedAt: null,
            }}
            stages={{
              s1Read: false,
              s2Unlocked: false,
              s2Passed: false,
              s3Unlocked: false,
              s3Passed: false,
            }}
            certificateCode={null}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getAllByRole('link', { name: uzMessages.course.signInAction })).toHaveLength(3);
    expect(screen.getAllByText(uzMessages.course.signInLockReason)).toHaveLength(2);
    unmount();

    const userClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    userClient.setQueryData(sessionKeys.me(), baseUser);
    userClient.setQueryData(attemptKeys.active(), { attempt: null });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={userClient}>
          <CourseStages
            topicId="constitution"
            progress={{
              readAt: null,
              s2Best: 73,
              s2PassedAt: null,
              s3Best: null,
              s3PassedAt: null,
            }}
            stages={{
              s1Read: false,
              s2Unlocked: false,
              s2Passed: false,
              s3Unlocked: false,
              s3Passed: false,
            }}
            certificateCode={null}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(uzMessages.course.stage2LockReason)).toBeInTheDocument();
    expect(screen.getByText('Avval 2-bosqichda kamida 80% natija oling.')).toBeInTheDocument();
    expect(screen.getByText('Eng yaxshi natija: 73%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: uzMessages.course.startStage2 })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('shows empty profile name warning on stage 3, active attempt resume, and certificate link', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(sessionKeys.me(), { ...baseUser, name: '   ' });
    client.setQueryData(attemptKeys.active(), { attempt: activeS2Attempt });

    render(
      <NextIntlClientProvider locale="uz" messages={uzMessages}>
        <QueryClientProvider client={client}>
          <CourseStages
            topicId="constitution"
            progress={{
              readAt: '2026-12-08T08:00:00.000Z',
              s2Best: 87,
              s2PassedAt: '2026-12-08T08:10:00.000Z',
              s3Best: 95,
              s3PassedAt: '2026-12-08T08:25:00.000Z',
            }}
            stages={{
              s1Read: true,
              s2Unlocked: true,
              s2Passed: true,
              s3Unlocked: true,
              s3Passed: true,
            }}
            certificateCode="MHP-2345-ABCD"
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      uzMessages.course.errors.profileNameRequired,
    );
    expect(screen.getByRole('link', { name: uzMessages.course.goToProfile })).toHaveAttribute(
      'href',
      '/profil',
    );
    expect(screen.getByRole('button', { name: uzMessages.course.retakeStage })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('link', { name: uzMessages.course.resumeStage })).toHaveAttribute(
      'href',
      `/test/${activeS2Attempt.id}`,
    );
    expect(screen.getByRole('link', { name: 'Sertifikat (MHP-2345-ABCD)' })).toHaveAttribute(
      'href',
      '/sertifikat/MHP-2345-ABCD',
    );
  });
});
