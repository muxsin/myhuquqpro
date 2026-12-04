'use client';

import { create } from 'zustand';

export type AttemptPositionState = {
  positions: Readonly<Record<string, number>>;
  setPosition: (attemptId: string, position: number) => void;
  clearPosition: (attemptId: string) => void;
  reset: () => void;
};

export const useAttemptPositionStore = create<AttemptPositionState>((set) => ({
  positions: {},
  setPosition: (attemptId, position) =>
    set((state) => ({
      positions: {
        ...state.positions,
        [attemptId]: Math.max(0, Math.trunc(position)),
      },
    })),
  clearPosition: (attemptId) =>
    set((state) => {
      if (!(attemptId in state.positions)) {
        return state;
      }
      const next = { ...state.positions };
      delete next[attemptId];
      return { positions: next };
    }),
  reset: () => set({ positions: {} }),
}));
