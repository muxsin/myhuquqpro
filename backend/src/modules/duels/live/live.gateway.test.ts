import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureAllEvents,
  closeAllRigs,
  connectUser,
  setupRig,
} from '../../../../tests/helpers/live-gateway-rig.js';
import { reduceLiveEvent } from './live.engine.js';
import {
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  duelCountdownEventSchema,
  duelFinishedEventSchema,
  duelLobbyEventSchema,
  duelOpponentStatusEventSchema,
  duelProgressEventSchema,
  duelQuestionEventSchema,
  duelStateEventSchema,
} from './live.events.js';
import type { SocketAck } from './live.events.js';

afterEach(closeAllRigs);

describe('attachLiveDuelGateway (unit + Socket.IO)', () => {
  it('runs a full multi-round duel over Socket.IO with strict schemas and zero leaked keys', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 30,
        roundMs: 60_000,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    const e1 = captureAllEvents(c1);
    const e2 = captureAllEvents(c2);

    const badJoinAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
      cheat: true,
    })) as SocketAck;
    expect(badJoinAck.ok).toBe(false);
    if (!badJoinAck.ok) expect(badJoinAck.error.code).toBe('VALIDATION_ERROR');

    expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });
    expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });

    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.LOBBY)).toBe(true);
    });
    const lobbySample = e1.find((e) => e.name === LIVE_SERVER_EVENTS.LOBBY)!.payload;
    expect(duelLobbyEventSchema.safeParse(lobbySample).success).toBe(true);

    expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY)).toEqual({ ok: true });
    expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})).toEqual({ ok: true });

    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.COUNTDOWN)).toBe(true);
    });
    const countdownPayload = e1.find((e) => e.name === LIVE_SERVER_EVENTS.COUNTDOWN)!.payload;
    expect(duelCountdownEventSchema.safeParse(countdownPayload).success).toBe(true);

    rig.advanceTime(35);
    await vi.waitFor(() => {
      expect(e1.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toHaveLength(1);
      expect(e2.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toHaveLength(1);
    });
    const q0 = e1.find((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)!.payload;
    expect(duelQuestionEventSchema.safeParse(q0).success).toBe(true);

    const badAnswerAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 25,
      choice: 0,
    })) as SocketAck;
    expect(badAnswerAck.ok).toBe(false);
    if (!badAnswerAck.ok) expect(badAnswerAck.error.code).toBe('VALIDATION_ERROR');

    const futureAnswerAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 1,
      choice: 0,
    })) as SocketAck;
    expect(futureAnswerAck.ok).toBe(false);

    const [a1Res, a2Res] = (await Promise.all([
      c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 0 }),
      c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 1 }),
    ])) as [SocketAck, SocketAck];
    expect(a1Res).toEqual({ ok: true });
    expect(a2Res).toEqual({ ok: true });

    const dupAnswerAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: 0,
    })) as SocketAck;
    expect(dupAnswerAck.ok).toBe(false);

    rig.advanceTime(25);
    await vi.waitFor(() => {
      expect(e1.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toHaveLength(2);
    });

    expect(
      await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 1, choice: 1 }),
    ).toEqual({ ok: true });
    expect(
      await c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 1, choice: 0 }),
    ).toEqual({ ok: true });

    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
      expect(e2.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });

    const f1 = duelFinishedEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    const f2 = duelFinishedEventSchema.parse(
      e2.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(f1.myAttemptId).toBe(rig.attemptIds.a1);
    expect(f2.myAttemptId).toBe(rig.attemptIds.a2);
    expect(f1.winnerSeat).toBe(1);
    expect(rig.recordedAnswers).toHaveLength(4);
    expect(rig.finalizedCalls).toHaveLength(1);
    const progressEvents = e1.filter((e) => e.name === LIVE_SERVER_EVENTS.PROGRESS);
    expect(progressEvents.length).toBeGreaterThanOrEqual(2);
    for (const ev of progressEvents) {
      expect(duelProgressEventSchema.safeParse(ev.payload).success).toBe(true);
    }
  });

  it('rejects non-seated users, unknown slugs, and link-mode duels with error and disconnect', async () => {
    const rig = await setupRig();
    const outsider = await connectUser(rig, rig.users.outsider);
    const outsiderEvents = captureAllEvents(outsider);
    const outsiderDisconnected = new Promise<void>((resolve) => {
      outsider.once('disconnect', () => {
        resolve();
      });
    });
    const ack = (await outsider.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
    })) as SocketAck;
    expect(ack.ok).toBe(false);
    if (!ack.ok) expect(ack.error.code).toBe('FORBIDDEN');
    await outsiderDisconnected;
    expect(outsiderEvents.some((e) => e.name === LIVE_SERVER_EVENTS.ERROR)).toBe(true);

    const c1 = await connectUser(rig, rig.users.u1);
    const c1Disconnected = new Promise<void>((resolve) => {
      c1.once('disconnect', () => {
        resolve();
      });
    });
    const unknownAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: 'MissingSlug',
    })) as SocketAck;
    expect(unknownAck.ok).toBe(false);
    if (!unknownAck.ok) expect(unknownAck.error.code).toBe('NOT_FOUND');
    await c1Disconnected;
  });

  it('handles reconnect within window, opponent-status, forfeit on timeout, and socket rate limiting', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 20,
        roundMs: 300,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    const e1 = captureAllEvents(c1);
    const e2 = captureAllEvents(c2);

    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY);
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY);

    rig.advanceTime(25);
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toBe(true);
    });

    c2.disconnect();
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS)).toBe(true);
    });
    const oppDown = duelOpponentStatusEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS)!.payload,
    );
    expect(oppDown.connected).toBe(false);
    expect(oppDown.reconnectBy).not.toBeNull();

    rig.advanceTime(40);
    const c2Rejoined = await connectUser(rig, rig.users.u2);
    const e2Rejoined = captureAllEvents(c2Rejoined);
    await c2Rejoined.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });

    await vi.waitFor(() => {
      expect(e2Rejoined.some((e) => e.name === LIVE_SERVER_EVENTS.STATE)).toBe(true);
      expect(
        e1.filter((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS).length,
      ).toBeGreaterThanOrEqual(2);
    });
    const snapshot = duelStateEventSchema.parse(
      e2Rejoined.find((e) => e.name === LIVE_SERVER_EVENTS.STATE)!.payload,
    );
    expect(snapshot.phase).toBe('question');
    expect(snapshot.mySeat).toBe(2);

    c2Rejoined.disconnect();
    await vi.waitFor(() => {
      expect(
        e1.filter((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS).length,
      ).toBeGreaterThanOrEqual(3);
    });
    rig.advanceTime(90);
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const forfeited = duelFinishedEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(forfeited.reason).toBe('forfeit');
    expect(forfeited.forfeitSeat).toBe(2);
    expect(forfeited.winnerSeat).toBe(1);

    const rigRate = await setupRig({ questionCount: 2 });
    const spammer = await connectUser(rigRate, rigRate.users.u1);
    const spammerEvents = captureAllEvents(spammer);
    await spammer.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rigRate.duel.slug });
    for (let i = 0; i < 15; i += 1) {
      spammer.emit(LIVE_CLIENT_EVENTS.READY, {});
    }
    await vi.waitFor(() => {
      expect(
        spammerEvents.some(
          (e) =>
            e.name === LIVE_SERVER_EVENTS.ERROR &&
            (e.payload as { code: string }).code === 'RATE_LIMITED',
        ),
      ).toBe(true);
    });
    expect(e2).toBeDefined();
  });

  it('handles duel:leave in lobby and active play, multi-tab same seat, and lifecycle hooks', async () => {
    const lobbyRig = await setupRig({ seat2Joined: false });
    const c1 = await connectUser(lobbyRig, lobbyRig.users.u1);
    const e1 = captureAllEvents(c1);
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: lobbyRig.duel.slug });

    // onSeatJoined merges seat2 inside lock without clobbering seat1.connected
    const currentLobbyState = (await lobbyRig.stateStore.get(lobbyRig.duel.id))!;
    const candidateFromHttp = reduceLiveEvent(
      {
        ...currentLobbyState,
        seat1: { ...currentLobbyState.seat1, connected: false, ready: false },
      },
      {
        type: 'seat_joined',
        userId: lobbyRig.users.u2.id,
        name: lobbyRig.users.u2.name,
        nowMs: 1_000_005,
      },
    ).state;
    await lobbyRig.gateway.onSeatJoined(candidateFromHttp);
    await vi.waitFor(() => {
      const lobbies = e1.filter((e) => e.name === LIVE_SERVER_EVENTS.LOBBY);
      expect(lobbies.length).toBeGreaterThanOrEqual(2);
    });
    const afterJoinLobby = (await lobbyRig.stateStore.get(lobbyRig.duel.id))!;
    expect(afterJoinLobby.seat1.connected).toBe(true);
    expect(afterJoinLobby.seat2?.userId).toBe(lobbyRig.users.u2.id);

    // Leave during lobby -> abandoned
    const leaveLobbyAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {})) as SocketAck;
    expect(leaveLobbyAck).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const abandonedFinish = duelFinishedEventSchema.parse(
      e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(abandonedFinish.reason).toBe('abandoned');

    // Leave during active question + multi-tab same seat (1st tab disconnect keeps seat connected)
    const activeRig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 15,
        roundMs: 400,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 200,
      },
    });
    const tabA = await connectUser(activeRig, activeRig.users.u1);
    const tabB = await connectUser(activeRig, activeRig.users.u1);
    const p2 = await connectUser(activeRig, activeRig.users.u2);
    const p2Events = captureAllEvents(p2);

    await tabA.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: activeRig.duel.slug });
    await tabB.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: activeRig.duel.slug });
    await p2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: activeRig.duel.slug });

    await tabA.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await p2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    activeRig.advanceTime(25);
    await vi.waitFor(() => {
      expect(p2Events.some((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toBe(true);
    });

    tabA.disconnect();
    await new Promise((r) => setTimeout(r, 25));
    expect(p2Events.some((e) => e.name === LIVE_SERVER_EVENTS.OPPONENT_STATUS)).toBe(false);

    const activeLeaveAck = (await tabB.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {})) as SocketAck;
    expect(activeLeaveAck).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(p2Events.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const forfeitFinish = duelFinishedEventSchema.parse(
      p2Events.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)!.payload,
    );
    expect(forfeitFinish.reason).toBe('forfeit');
    expect(forfeitFinish.forfeitSeat).toBe(1);
    expect(forfeitFinish.winnerSeat).toBe(2);

    // onDuelExpired + recoverOnBoot + expiry timer path
    const expiryRig = await setupRig({
      duelOverrides: {
        expiresAt: new Date(1_000_030),
      },
    });
    const expClient = await connectUser(expiryRig, expiryRig.users.u1);
    const expEvents = captureAllEvents(expClient);
    await expClient.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: expiryRig.duel.slug });
    await expiryRig.gateway.onDuelExpired(expiryRig.duel.id, [expiryRig.users.u1.id]);
    await vi.waitFor(() => {
      expect(
        expEvents.some(
          (e) =>
            e.name === LIVE_SERVER_EVENTS.ERROR && (e.payload as { code: string }).code === 'GONE',
        ),
      ).toBe(true);
    });

    vi.mocked(expiryRig.liveService.recoverInProgressLiveDuelsOnBoot).mockResolvedValueOnce({
      abandonedCount: 1,
      expiredCount: 1,
      survivingWaiting: [expiryRig.duel],
    });
    await expiryRig.gateway.recoverOnBoot();
    expect(expiryRig.timers.has(expiryRig.duel.id, 'expiry')).toBe(true);
    expiryRig.advanceTime(40);
    expiryRig.gateway.onDuelCreated({
      ...(await expiryRig.stateStore.get(expiryRig.duel.id))!,
      expiresAtMs: 1_000_020,
    });
    await vi.waitFor(() => {
      expect(expiryRig.liveService.expireWaitingLiveDuel).toHaveBeenCalled();
    });
  });

  it('validates payloads, handles pre-join / expired / link-mode / terminal duels and unavailable store', async () => {
    const rig = await setupRig();
    const c1 = await connectUser(rig, rig.users.u1);
    const e1 = captureAllEvents(c1);

    // Pre-join actions return 403 FORBIDDEN
    const preReady = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})) as SocketAck;
    expect(preReady.ok).toBe(false);
    if (!preReady.ok) expect(preReady.error.code).toBe('FORBIDDEN');

    // Invalid payloads return VALIDATION_ERROR
    const badJoin = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: 'ab' })) as SocketAck;
    expect(badJoin.ok).toBe(false);
    if (!badJoin.ok) expect(badJoin.error.code).toBe('VALIDATION_ERROR');

    const badReady = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, { extra: 1 })) as SocketAck;
    expect(badReady.ok).toBe(false);
    if (!badReady.ok) expect(badReady.error.code).toBe('VALIDATION_ERROR');

    const badLeave = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, { extra: 1 })) as SocketAck;
    expect(badLeave.ok).toBe(false);
    if (!badLeave.ok) expect(badLeave.error.code).toBe('VALIDATION_ERROR');

    // Terminal finished duel emits duel:finished immediately on join
    rig.duel.status = 'finished';
    const finishedJoinAck = (await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
    })) as SocketAck;
    expect(finishedJoinAck).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });

    // Expired status duel returns GONE and disconnects
    const rigExpired = await setupRig({ duelOverrides: { status: 'expired' } });
    const cExp = await connectUser(rigExpired, rigExpired.users.u1);
    const expAck = (await cExp.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rigExpired.duel.slug,
    })) as SocketAck;
    expect(expAck.ok).toBe(false);
    if (!expAck.ok) expect(expAck.error.code).toBe('GONE');

    // Link-mode duel returns FORBIDDEN and disconnects
    const rigLink = await setupRig({ duelOverrides: { mode: 'link' } });
    const cLink = await connectUser(rigLink, rigLink.users.u1);
    const linkAck = (await cLink.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rigLink.duel.slug,
    })) as SocketAck;
    expect(linkAck.ok).toBe(false);
    if (!linkAck.ok) expect(linkAck.error.code).toBe('FORBIDDEN');

    // Store unavailable returns LIVE_UNAVAILABLE
    vi.spyOn(rig.stateStore, 'isAvailable').mockReturnValue(false);
    const cUnavail = await connectUser(rig, rig.users.u1);
    const unavailAck = (await cUnavail.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
    })) as SocketAck;
    expect(unavailAck.ok).toBe(false);
    if (!unavailAck.ok) expect(unavailAck.error.code).toBe('LIVE_UNAVAILABLE');
  });

  it('does not bind dead sockets or clear reconnect timers if client disconnects mid-join await', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 15,
        roundMs: 400,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 200,
      },
    });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    rig.advanceTime(25);
    await vi.waitFor(async () => {
      const st = await rig.stateStore.get(rig.duel.id);
      expect(st?.phase).toBe('question');
    });

    c2.disconnect();
    await vi.waitFor(async () => {
      const st = await rig.stateStore.get(rig.duel.id);
      expect(st?.seat2?.connected).toBe(false);
    });
    const deadlineBeforeRejoin = (await rig.stateStore.get(rig.duel.id))!.seat2!
      .reconnectDeadlineMs;
    expect(deadlineBeforeRejoin).not.toBeNull();
    expect(rig.timers.has(rig.duel.id, 'reconnect:2')).toBe(true);

    // Case A: disconnect mid liveStateStore.get await during rejoin
    const c2Mid = await connectUser(rig, rig.users.u2);
    const origGet = rig.stateStore.get.bind(rig.stateStore);
    let releaseGet!: () => void;
    const getEntered = new Promise<void>((resolve) => {
      vi.spyOn(rig.stateStore, 'get').mockImplementationOnce(async (duelId) => {
        resolve();
        await new Promise<void>((r) => {
          releaseGet = r;
        });
        return origGet(duelId);
      });
    });

    c2Mid.emit(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await getEntered;
    c2Mid.disconnect();
    await new Promise((r) => setTimeout(r, 20));
    releaseGet();
    await new Promise((r) => setTimeout(r, 25));

    const stateAfterMidAbort = (await rig.stateStore.get(rig.duel.id))!;
    expect(stateAfterMidAbort.seat2?.connected).toBe(false);
    expect(stateAfterMidAbort.seat2?.reconnectDeadlineMs).toBe(deadlineBeforeRejoin);
    expect(rig.timers.has(rig.duel.id, 'reconnect:2')).toBe(true);

    // Case B: disconnect while applyEffects (liveStateStore.set) is awaiting -> detaches immediately after lock
    const rigB = await setupRig();
    const b1 = await connectUser(rigB, rigB.users.u1);
    const origSet = rigB.stateStore.set.bind(rigB.stateStore);
    let releaseSet!: () => void;
    const setEntered = new Promise<void>((resolve) => {
      vi.spyOn(rigB.stateStore, 'set').mockImplementationOnce(async (state) => {
        resolve();
        await new Promise<void>((r) => {
          releaseSet = r;
        });
        return origSet(state);
      });
    });

    b1.emit(LIVE_CLIENT_EVENTS.JOIN, { slug: rigB.duel.slug });
    await setEntered;
    b1.disconnect();
    await new Promise((r) => setTimeout(r, 20));
    releaseSet();
    await vi.waitFor(async () => {
      const st = await rigB.stateStore.get(rigB.duel.id);
      expect(st?.seat1.connected).toBe(false);
    });
  });
});
