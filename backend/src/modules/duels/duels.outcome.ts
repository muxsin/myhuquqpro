export type DuelSeatResult = 'win' | 'lose' | 'draw';

export type DuelOutcomeSeatInput = {
  userId: string;
  correctCount: number;
  durationMs: number;
};

export type DuelOutcome = {
  seat1Result: DuelSeatResult;
  seat2Result: DuelSeatResult;
  winnerId: string | null;
};

const MAX_INT32_MS = 2_147_483_647;

export function computeDuelDurationMs(startedAt: Date, finishedAt: Date): number {
  const diff = Math.round(finishedAt.getTime() - startedAt.getTime());
  return Math.max(0, Math.min(MAX_INT32_MS, diff));
}

export function resolveDuelOutcome(
  seat1: DuelOutcomeSeatInput,
  seat2: DuelOutcomeSeatInput,
): DuelOutcome {
  if (seat1.correctCount > seat2.correctCount) {
    return { seat1Result: 'win', seat2Result: 'lose', winnerId: seat1.userId };
  }
  if (seat2.correctCount > seat1.correctCount) {
    return { seat1Result: 'lose', seat2Result: 'win', winnerId: seat2.userId };
  }
  if (seat1.durationMs < seat2.durationMs) {
    return { seat1Result: 'win', seat2Result: 'lose', winnerId: seat1.userId };
  }
  if (seat2.durationMs < seat1.durationMs) {
    return { seat1Result: 'lose', seat2Result: 'win', winnerId: seat2.userId };
  }
  return { seat1Result: 'draw', seat2Result: 'draw', winnerId: null };
}
