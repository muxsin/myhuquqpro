'use client';

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

const ATTEMPT_POSITION_STORAGE_KEY = 'mhp:attempt-positions';

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function getSessionStorage(): StateStorage {
  if (typeof window === 'undefined') {
    return noopStorage;
  }
  try {
    return window.sessionStorage;
  } catch {
    return noopStorage;
  }
}

export type AttemptPositionState = {
  positions: Readonly<Record<string, number>>;
  setPosition: (attemptId: string, position: number) => void;
  clearPosition: (attemptId: string) => void;
  reset: () => void;
};

export const useAttemptPositionStore = create<AttemptPositionState>()(
  persist(
    (set) => ({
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
    }),
    {
      name: ATTEMPT_POSITION_STORAGE_KEY,
      storage: createJSONStorage(getSessionStorage),
      partialize: (state) => ({ positions: state.positions }),
    },
  ),
);
