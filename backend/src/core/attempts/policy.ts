import type { AuthUser } from '../auth/active-user.js';
import type { Attempt } from '../db/schema/activity.js';
import type { Tx } from '../db/tx.js';

export type AttemptKind = Attempt['kind'];
export type AttemptSource = NonNullable<Attempt['source']>;
export type AttemptMode = 'practice' | 'exam';

export const ATTEMPT_GRADES = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'not_ready'] as const;
export type AttemptGrade = (typeof ATTEMPT_GRADES)[number];

export function computePercent(correct: number, total: number): number {
  if (total <= 0) return 0;
  const clampedCorrect = Math.max(0, Math.min(correct, total));
  return Math.round((clampedCorrect / total) * 100);
}

export function computeGrade(percent: number): AttemptGrade {
  if (percent >= 90) return 'A+';
  if (percent >= 80) return 'A';
  if (percent >= 70) return 'B+';
  if (percent >= 60) return 'B';
  if (percent >= 50) return 'C+';
  if (percent >= 40) return 'C';
  return 'not_ready';
}

export type SelectedAttemptItem = {
  questionId: string;
  optionOrder: number[] | null;
  section?: string | undefined;
};

export type AttemptCreateInput = {
  kind: AttemptKind;
  topicId?: string | undefined;
  timerMinutes?: number | undefined;
  source?: AttemptSource | undefined;
  retryOf?: string | undefined;
};

export type AttemptPolicyContext = {
  tx: Tx;
  user: AuthUser | null;
  now: Date;
  input: AttemptCreateInput;
};

export type AttemptFinishContext = {
  attemptId: string;
  userId: string | null;
  kind: AttemptKind;
  source: AttemptSource | null;
  topicId: string | null;
  questionCount: number;
  correctCount: number;
  newCorrectCount: number;
  percent: number;
  grade: AttemptGrade;
  startedAt: Date;
  finishedAt: Date;
};

export type AttemptFinishEffects = {
  coinsAwarded?: number | undefined;
  xpAwarded?: number | undefined;
  certificateCode?: string | null | undefined;
  afterCommit?: (() => Promise<void>) | undefined;
};

export type AttemptRewardInput = {
  attemptId: string;
  userId: string;
  kind: AttemptKind;
  newCorrectCount: number;
  percent: number;
};

export type AttemptRewardsResult = {
  coinsAwarded: number;
  xpAwarded: number;
  afterCommit?: (() => Promise<void>) | undefined;
};

export type AttemptRewardsHook = {
  awardAttemptRewards: (tx: Tx, ctx: AttemptRewardInput) => Promise<AttemptRewardsResult>;
};

export type AttemptPolicy = {
  readonly kind: AttemptKind;
  readonly mode: AttemptMode;
  gate: (ctx: AttemptPolicyContext) => Promise<void> | void;
  durationSeconds: (input: AttemptCreateInput) => number | null;
  select: (ctx: AttemptPolicyContext) => Promise<readonly SelectedAttemptItem[]>;
  onFinish?:
    | ((
        tx: Tx,
        ctx: AttemptFinishContext,
      ) => Promise<AttemptFinishEffects | undefined> | Promise<void>)
    | undefined;
};
