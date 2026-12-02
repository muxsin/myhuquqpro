---
id: 014
title: Build live duels over Socket.IO in timed rounds
status: idea
depends: [013]
created: 2026-12-02
updated: 2026-12-02
---

# 014 · Duel: live mode

## 1. Goal

Two signed-in players meet in a lobby, mark ready, and answer the same 25 questions in 30-second rounds over Socket.IO. They see each other's progress, survive a short disconnect, and get a stored result.

## 2. Spec and decisions

- architecture/realtime.md, ADR 0010 (live), spec/05-duel (Mode "live"), ADR 0008.
- Q12: synchronised rounds, the same question for both players, 30 s each. A round ends when both have answered or the time runs out. An unanswered question counts as wrong.
- Q11: both players must be signed in.
- Tie-break: score, then lower total answer time (sum of per-round server ms, with 30 000 for unanswered), else draw.
- Reconnect window 30 s. After that the absent player forfeits and the other wins. Waiting duels expire after 15 min.
- Rewards: the standard per-question reward on each player's `duel` attempt (013). No win bonus.

## 3. Approach

Creating the duel and joining a seat use the REST endpoints from 013 (`mode: 'live'`). Everything after that runs over sockets. Round logic is a pure reducer `live.engine.ts` (state plus event or tick gives new state plus effects), which makes it testable without sockets. The gateway applies the effects: emits, timers, and writes to attempt items. State is stored in Redis at `mhp:duel:<id>` (TTL 1 h, refreshed on each change) behind a `LiveStateStore` interface with an in-memory version for tests. Timers are in-process `setTimeout`s keyed by duel id (single API process). At the last round the server finishes both attempts through 007's service, so rewards, the 013 settle hook and the winner run in one transaction.
Rejected: a free race over 25 questions (Q12 chose rounds). Postgres-only state (too many writes per second at peak).

## 4. Steps

- [ ] `feat: socket server and auth`: `core/realtime/socket-server.ts` on path `/socket.io`, `maxHttpBufferSize` 4 kB, ping 25 s / 20 s. `socket-auth.ts` requires `Origin` = `APP_URL`, reads the access cookie and verifies the JWT. A user who is blocked or has no token is rejected. Each IP may make 20 handshakes per minute, and each user may hold at most 3 sockets.
- [ ] `feat: socket rate limit`: `socket-rate-limit.ts` allows 10 events per second per socket. Extra events are dropped with `duel:error { code: 'RATE_LIMITED' }`, and 3 over-limit windows within 60 s disconnect the socket.
- [ ] `feat: live event schemas`: `live.events.ts` defines Zod schemas for client events `duel:join { slug }`, `duel:ready`, `duel:answer { questionIndex 0–24, choice 0–3 }` and `duel:leave`, and for server events `duel:lobby`, `duel:countdown { startsAt }`, `duel:question { index, total, topicName, text, options[4], endsAt, serverNow }`, `duel:progress`, `duel:opponent-status`, `duel:state`, `duel:finished` and `duel:error`. Invalid payloads get an error ack and change nothing.
- [ ] `feat: live engine`: a pure reducer covers lobby → both ready → 3 s countdown → rounds → finished. An answer is accepted only for the current index, received at or before `endsAt`, and only once per seat. A round closes when both have answered or at `endsAt`, and the next question follows 1 000 ms later. Unit tests drive it with fake time.
- [ ] `feat: live state store`: Redis implementation plus a memory implementation for tests. A user→duel index blocks a user from being in 2 active live duels (409 on create or join).
- [ ] `feat: create and join live`: POST `/duels { mode: 'live' }` sets `seconds_per_question` 30 and `expires_at = now + 15 min` and creates no attempts yet. Join reserves seat 2. Both attempts are created with preset questions when the countdown ends.
- [ ] `feat: live gateway`: `live.gateway.ts` joins room `duel:<id>` for seated users only (otherwise 403 error and disconnect). It stores each answer in `attempt_items` with server `answered_at`, sends `duel:progress` (per seat: answered count, score, answered-this-round) after every answer and every round close, and never sends a correct index before `duel:finished`.
- [ ] `feat: reconnect and forfeit`: on disconnect the opponent gets `opponent-status { connected: false, reconnectBy }` while rounds keep running. If the player returns within 30 s they get a `duel:state` snapshot. After 30 s, or on `duel:leave`, the player forfeits: both attempts finish with their current answers, and the other seat gets `win`. If both are gone, the duel is `abandoned` with no winner. In the lobby a disconnect only clears ready.
- [ ] `feat: expiry and boot recovery`: waiting duels become `expired` after 15 min (timer plus lazy check). On API start, live duels left `in_progress` are finished with their current answers and marked `abandoned`.
- [ ] `feat: live client`: `shared/api/socket-client.ts` is dynamically imported only in the duel room. `entities/duel/model/live-events.ts` validates server events with Zod. `widgets/duel-live` has `Lobby` (both names, ready state), `Countdown`, `LiveQuestion` (countdown from `endsAt` adjusted by `serverNow`, options locked after answer, keyboard 1–4), `DuelScoreboard`, and a reconnect banner. Sockets and timers are cleaned up on unmount.
- [ ] `feat: live mode in create flow`: `DuelInvite` offers link or live. `views/duel-room` switches on mode. When finished, it links to `/natija/[attemptId]` for review.
- [ ] `docs: nginx websocket note`: deployment.md and plan 020 add `location /socket.io/` with `proxy_http_version 1.1`, `Upgrade`/`Connection` headers and `proxy_read_timeout 75s`.
- [ ] `test: live integration`: `socket.io-client` against `createApp` on a random port covers the full duel, timeouts, reconnect, forfeit, auth and rate limits. A Playwright test plays one live duel in 2 contexts. A k6 or socket script runs 50 concurrent duels.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/core/realtime/{socket-server,socket-auth,socket-rate-limit}.ts` | backend core | new |
| `backend/src/modules/duels/live/{live.gateway,live.engine,live.events,live.state,live.timers,live.service}.ts` | backend | new |
| `backend/src/modules/duels/live/*.test.ts`, `core/realtime/*.test.ts` | backend tests | new |
| `backend/src/server.ts` | backend | attach Socket.IO, shutdown, boot recovery |
| `backend/src/modules/duels/duels.service.ts` | backend | live create/join rules |
| `front/src/shared/api/socket-client.ts`, `entities/duel/model/live-events.ts` | front | new |
| `front/src/widgets/duel-live/*`, `views/duel-room`, `features/create-duel` | front | live UI |
| `knowledge-base/architecture/{realtime,deployment}.md` | docs | events list, nginx |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, unauthenticated handshake rejected, wrong Origin rejected, non-seated user rejected, 422 on bad payload, and abuse (answer for a future or past index, double answer, answer after `endsAt`, 50 events per second, third user joining, 2 active duels per user)
- [ ] Front: states (lobby, countdown, question, waiting for opponent, reconnecting, finished, expired, signed out), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] A full duel has exactly 25 rounds. Each round closes at most 30 s + 100 ms after `duel:question`, or within 100 ms of the second answer.
- [ ] No `duel:question` or `duel:progress` payload contains a correct index or answer key, checked over every event in the integration test.
- [ ] Reconnect at 29 s restores the same question and score. At 31 s the absent player has `lose` and the other `win`.
- [ ] Tie-break test: 20 correct and 210 000 ms against 20 and 190 000 ms → the second seat wins. Equal totals → draw.
- [ ] A waiting live duel at 15 min + 1 s has status `expired`, and its Redis key is gone within the TTL.
- [ ] Rewards equal 007's formula per attempt, paid once, and persisted in one transaction with the outcome.
- [ ] `socket.io-client` is absent from the first-load JS of every public page.

## 7. Risks and notes

- realtime.md:13 starts the countdown on opponent join. spec/05:66 and this plan use a ready step. docs change needed: realtime.md step 2.
- spec/05:72 says in-memory room state, realtime.md:20 says Redis, and backend.md:38 makes Redis optional. Plan: Redis is required for live mode, and POST `/duels { mode: 'live' }` returns 503 when Redis is down.
- ADR 0010:7 says ties go to "first to finish all questions", which does not fit rounds. Use total answer time. docs change needed in the ADR.
- An API restart ends live duels in progress (boot recovery marks them `abandoned`). This is accepted for one process. Several processes would need the Redis adapter and a new ADR.
- No correct-answer reveal between rounds. Review happens on the result page. Owner may want a per-round reveal.
