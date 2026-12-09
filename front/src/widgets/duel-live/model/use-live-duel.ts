'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { computeServerClockOffset } from '@/entities/attempt';
import {
  DuelCountdownEventSchema,
  DuelErrorEventSchema,
  DuelFinishedEventSchema,
  DuelLobbyEventSchema,
  DuelOpponentStatusEventSchema,
  DuelProgressEventSchema,
  DuelQuestionEventSchema,
  DuelStateEventSchema,
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  SocketAckSchema,
  duelKeys,
  type DuelFinishedEvent,
  type DuelQuestionEvent,
  type LivePhase,
  type LiveSeatNumber,
} from '@/entities/duel';
import { sessionKeys } from '@/entities/session';
import { createLiveSocket, isSocketAuthError, refreshAuthSession } from '@/shared/api';
import { DUEL_QUESTION_COUNT } from '@/shared/config';

export type LiveConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'auth_error';

export type LiveDuelSeatState = Readonly<{
  seat: LiveSeatNumber;
  name: string;
  ready: boolean;
  connected: boolean;
  reconnectBy: string | null;
  answeredCount: number;
  score: number;
  answeredThisRound: boolean;
}>;

export type LiveDuelState = Readonly<{
  connectionState: LiveConnectionState;
  phase: LivePhase | null;
  mySeat: LiveSeatNumber | null;
  total: number;
  question: DuelQuestionEvent | null;
  myChoice: number | null;
  roundClosed: boolean;
  startsAt: string | null;
  nextRoundAt: string | null;
  expiresAt: string | null;
  clockOffsetMs: number;
  seats: readonly LiveDuelSeatState[];
  finished: DuelFinishedEvent | null;
  readyPending: boolean;
  answerPending: boolean;
  leavePending: boolean;
  errorCode: string | null;
}>;

export type UseLiveDuelResult = LiveDuelState &
  Readonly<{
    markReady: () => void;
    submitAnswer: (choice: number) => void;
    leaveDuel: () => void;
    reconnect: () => void;
  }>;

const TERMINAL_PHASES: ReadonlySet<LivePhase> = new Set(['finished', 'expired', 'abandoned']);

function isTerminalPhase(phase: LivePhase | null): boolean {
  return phase !== null && TERMINAL_PHASES.has(phase);
}

function isExpiredErrorCode(code: string): boolean {
  return code === 'GONE' || code === 'DUEL_EXPIRED';
}

const INITIAL_STATE: LiveDuelState = {
  connectionState: 'connecting',
  phase: null,
  mySeat: null,
  total: DUEL_QUESTION_COUNT,
  question: null,
  myChoice: null,
  roundClosed: false,
  startsAt: null,
  nextRoundAt: null,
  expiresAt: null,
  clockOffsetMs: 0,
  seats: [],
  finished: null,
  readyPending: false,
  answerPending: false,
  leavePending: false,
  errorCode: null,
};

export function useLiveDuel(
  slug: string,
  initialTotal: number = DUEL_QUESTION_COUNT,
): UseLiveDuelResult {
  const queryClient = useQueryClient();
  const [state, setState] = useState<LiveDuelState>(() => ({
    ...INITIAL_STATE,
    total: initialTotal,
  }));

  const socketRef = useRef<Socket | null>(null);
  const phaseRef = useRef<LivePhase | null>(null);
  const finishInvalidatedRef = useRef(false);

  useEffect(() => {
    phaseRef.current = state.phase;
  }, [state.phase]);

  const invalidateOnTerminal = useCallback(() => {
    if (finishInvalidatedRef.current) {
      return;
    }
    finishInvalidatedRef.current = true;
    void queryClient.invalidateQueries({ queryKey: duelKeys.all });
    void queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
  }, [queryClient]);

  useEffect(() => {
    if (!slug) {
      return;
    }

    let cancelled = false;
    finishInvalidatedRef.current = false;

    const handleAckError = (ack: unknown) => {
      if (ack === undefined) {
        return;
      }
      const parsed = SocketAckSchema.safeParse(ack);
      if (!parsed.success || parsed.data.ok) {
        return;
      }
      const { code } = parsed.data.error;
      const expired = isExpiredErrorCode(code);
      setState((prev) => ({
        ...prev,
        phase: expired ? 'expired' : prev.phase,
        readyPending: false,
        answerPending: false,
        leavePending: false,
        errorCode: code,
      }));
      if (expired) {
        invalidateOnTerminal();
      }
    };

    void (async () => {
      let socket: Socket;
      try {
        socket = await createLiveSocket({
          autoConnect: false,
          onAuthError: () => {
            if (cancelled) {
              return;
            }
            setState((prev) => ({
              ...prev,
              connectionState: 'auth_error',
              readyPending: false,
              answerPending: false,
              leavePending: false,
              errorCode: 'UNAUTHORIZED',
            }));
          },
        });
      } catch {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            connectionState: 'reconnecting',
            errorCode: 'SOCKET_INIT_FAILED',
          }));
        }
        return;
      }

      if (cancelled) {
        socket.removeAllListeners();
        socket.disconnect();
        return;
      }

      socketRef.current = socket;

      socket.on('connect', () => {
        if (cancelled) {
          return;
        }
        setState((prev) => ({
          ...prev,
          connectionState: 'connected',
          errorCode: null,
        }));
        socket.emit(LIVE_CLIENT_EVENTS.JOIN, { slug }, (ack: unknown) => {
          if (cancelled) {
            return;
          }
          handleAckError(ack);
        });
      });

      let refreshing = false;

      socket.on('disconnect', (reason: string) => {
        if (cancelled || isTerminalPhase(phaseRef.current)) {
          return;
        }
        setState((prev) => ({
          ...prev,
          connectionState: prev.connectionState === 'auth_error' ? 'auth_error' : 'reconnecting',
        }));
        if (reason !== 'io server disconnect' || refreshing) {
          return;
        }
        refreshing = true;
        void refreshAuthSession()
          .catch(() => false)
          .then((ok) => {
            refreshing = false;
            if (cancelled || isTerminalPhase(phaseRef.current)) {
              return;
            }
            if (ok) {
              socket.connect();
              return;
            }
            setState((prev) => ({
              ...prev,
              connectionState: 'auth_error',
              readyPending: false,
              answerPending: false,
              leavePending: false,
              errorCode: 'UNAUTHORIZED',
            }));
            void queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
          });
      });

      socket.on('connect_error', (error: Error) => {
        if (cancelled || isTerminalPhase(phaseRef.current)) {
          return;
        }
        if (isSocketAuthError(error)) {
          return;
        }
        setState((prev) => ({
          ...prev,
          connectionState: prev.connectionState === 'auth_error' ? 'auth_error' : 'reconnecting',
        }));
      });

      socket.on(LIVE_SERVER_EVENTS.LOBBY, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelLobbyEventSchema.safeParse(rawPayload);
        if (!parsed.success || parsed.data.slug !== slug) {
          return;
        }
        const data = parsed.data;
        const clockOffsetMs = computeServerClockOffset(data.serverNow);
        setState((prev) => ({
          ...prev,
          phase: 'lobby',
          mySeat: data.mySeat,
          expiresAt: data.expiresAt,
          clockOffsetMs,
          seats: data.seats.map((seat) => ({
            seat: seat.seat,
            name: seat.name,
            ready: seat.ready,
            connected: seat.connected,
            reconnectBy: null,
            answeredCount: 0,
            score: 0,
            answeredThisRound: false,
          })),
          readyPending: false,
          errorCode: null,
        }));
      });

      socket.on(LIVE_SERVER_EVENTS.COUNTDOWN, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelCountdownEventSchema.safeParse(rawPayload);
        if (!parsed.success || parsed.data.slug !== slug) {
          return;
        }
        const data = parsed.data;
        const clockOffsetMs = computeServerClockOffset(data.serverNow);
        setState((prev) => ({
          ...prev,
          phase: 'countdown',
          startsAt: data.startsAt,
          clockOffsetMs,
          readyPending: false,
          errorCode: null,
        }));
      });

      socket.on(LIVE_SERVER_EVENTS.QUESTION, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelQuestionEventSchema.safeParse(rawPayload);
        if (!parsed.success || parsed.data.slug !== slug) {
          return;
        }
        const data = parsed.data;
        const clockOffsetMs = computeServerClockOffset(data.serverNow);
        setState((prev) => ({
          ...prev,
          phase: 'question',
          total: data.total,
          question: data,
          myChoice: null,
          roundClosed: false,
          answerPending: false,
          clockOffsetMs,
          seats: prev.seats.map((seat) => ({
            ...seat,
            answeredThisRound: false,
          })),
          errorCode: null,
        }));
      });

      socket.on(LIVE_SERVER_EVENTS.PROGRESS, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelProgressEventSchema.safeParse(rawPayload);
        if (!parsed.success || parsed.data.slug !== slug) {
          return;
        }
        const data = parsed.data;
        setState((prev) => {
          const previousBySeat = new Map(prev.seats.map((seat) => [seat.seat, seat]));
          const nextSeats: LiveDuelSeatState[] = data.seats.map((seat) => {
            const existing = previousBySeat.get(seat.seat);
            return {
              seat: seat.seat,
              name: seat.name,
              ready: existing?.ready ?? true,
              connected: seat.connected,
              reconnectBy: seat.connected ? null : (existing?.reconnectBy ?? null),
              answeredCount: seat.answeredCount,
              score: seat.score,
              answeredThisRound: seat.answeredThisRound,
            };
          });
          return {
            ...prev,
            phase: data.roundClosed ? 'between_rounds' : prev.phase,
            roundClosed: data.roundClosed,
            answerPending: false,
            seats: nextSeats,
          };
        });
      });

      socket.on(LIVE_SERVER_EVENTS.OPPONENT_STATUS, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelOpponentStatusEventSchema.safeParse(rawPayload);
        if (!parsed.success || parsed.data.slug !== slug) {
          return;
        }
        const data = parsed.data;
        const clockOffsetMs = computeServerClockOffset(data.serverNow);
        setState((prev) => ({
          ...prev,
          clockOffsetMs,
          seats: prev.seats.map((seat) =>
            seat.seat === data.seat
              ? {
                  ...seat,
                  connected: data.connected,
                  reconnectBy: data.reconnectBy,
                }
              : seat,
          ),
        }));
      });

      socket.on(LIVE_SERVER_EVENTS.STATE, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelStateEventSchema.safeParse(rawPayload);
        if (!parsed.success || parsed.data.slug !== slug) {
          return;
        }
        const data = parsed.data;
        const clockOffsetMs = computeServerClockOffset(data.serverNow);
        setState((prev) => ({
          ...prev,
          phase: data.phase,
          mySeat: data.mySeat,
          total: data.total,
          question: data.question,
          myChoice: data.myChoice,
          roundClosed: data.phase === 'between_rounds',
          startsAt: data.startsAt,
          nextRoundAt: data.nextRoundAt,
          expiresAt: data.expiresAt,
          clockOffsetMs,
          seats: data.seats,
          finished: data.finished,
          readyPending: false,
          answerPending: false,
          leavePending: false,
          errorCode: null,
        }));
        if (isTerminalPhase(data.phase)) {
          invalidateOnTerminal();
        }
      });

      socket.on(LIVE_SERVER_EVENTS.FINISHED, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelFinishedEventSchema.safeParse(rawPayload);
        if (!parsed.success || parsed.data.slug !== slug) {
          return;
        }
        const data = parsed.data;
        setState((prev) => ({
          ...prev,
          phase: data.status,
          roundClosed: true,
          answerPending: false,
          leavePending: false,
          finished: data,
          errorCode: null,
        }));
        invalidateOnTerminal();
      });

      socket.on(LIVE_SERVER_EVENTS.ERROR, (rawPayload: unknown) => {
        if (cancelled) {
          return;
        }
        const parsed = DuelErrorEventSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return;
        }
        const { code } = parsed.data;
        const expired = isExpiredErrorCode(code);
        setState((prev) => ({
          ...prev,
          phase: expired ? 'expired' : prev.phase,
          readyPending: false,
          answerPending: false,
          leavePending: false,
          errorCode: code,
        }));
        if (expired) {
          invalidateOnTerminal();
        }
      });

      socket.connect();
    })();

    return () => {
      cancelled = true;
      const activeSocket = socketRef.current;
      socketRef.current = null;
      if (activeSocket) {
        activeSocket.removeAllListeners();
        activeSocket.disconnect();
      }
    };
  }, [slug, invalidateOnTerminal, queryClient]);

  const markReady = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      return;
    }
    setState((prev) => ({
      ...prev,
      readyPending: true,
      errorCode: null,
    }));
    socket.emit(LIVE_CLIENT_EVENTS.READY, {}, (ack: unknown) => {
      if (ack === undefined) {
        setState((prev) => ({ ...prev, readyPending: false }));
        return;
      }
      const parsed = SocketAckSchema.safeParse(ack);
      if (parsed.success && !parsed.data.ok) {
        const { code } = parsed.data.error;
        setState((prev) => ({
          ...prev,
          readyPending: false,
          errorCode: code,
        }));
      } else {
        setState((prev) => ({ ...prev, readyPending: false }));
      }
    });
  }, []);

  const submitAnswer = useCallback(
    (choice: number) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        return;
      }
      if (
        !state.question ||
        state.phase !== 'question' ||
        state.roundClosed ||
        state.myChoice !== null ||
        state.answerPending
      ) {
        return;
      }
      const questionIndex = state.question.index;
      setState((prev) => ({
        ...prev,
        myChoice: choice,
        answerPending: true,
        errorCode: null,
      }));
      socket.emit(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex, choice }, (ack: unknown) => {
        if (ack === undefined) {
          setState((prev) => ({ ...prev, answerPending: false }));
          return;
        }
        const parsed = SocketAckSchema.safeParse(ack);
        if (parsed.success && !parsed.data.ok) {
          const { code } = parsed.data.error;
          setState((prev) => ({
            ...prev,
            myChoice:
              code === 'ALREADY_ANSWERED' || code === 'ROUND_EXPIRED' ? prev.myChoice : null,
            answerPending: false,
            errorCode: code,
          }));
        } else {
          setState((prev) => ({ ...prev, answerPending: false }));
        }
      });
    },
    [state.answerPending, state.myChoice, state.phase, state.question, state.roundClosed],
  );

  const leaveDuel = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      return;
    }
    setState((prev) => ({
      ...prev,
      leavePending: true,
      errorCode: null,
    }));
    socket.emit(LIVE_CLIENT_EVENTS.LEAVE, {}, (ack: unknown) => {
      if (ack === undefined) {
        setState((prev) => ({ ...prev, leavePending: false }));
        return;
      }
      const parsed = SocketAckSchema.safeParse(ack);
      if (parsed.success && !parsed.data.ok) {
        const { code } = parsed.data.error;
        setState((prev) => ({
          ...prev,
          leavePending: false,
          errorCode: code,
        }));
      } else {
        setState((prev) => ({ ...prev, leavePending: false }));
      }
    });
  }, []);

  const reconnect = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) {
      return;
    }
    if (!socket.connected) {
      setState((prev) => ({
        ...prev,
        connectionState: 'connecting',
      }));
      socket.connect();
    }
  }, []);

  return {
    ...state,
    markReady,
    submitAnswer,
    leaveDuel,
    reconnect,
  };
}
