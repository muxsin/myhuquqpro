# Live duel (real time)

Socket.IO on the API process, path `/socket.io`, `maxHttpBufferSize` 4 kB, ping 25 s / 20 s, `serveClient: false`. Used only by `live` duels ([ADR 0010](../decisions/0010-duel-modes.md)). Live mode requires Redis: without it `POST /duels { mode: 'live' }` and `POST /duels/:slug/join` return 503 `LIVE_UNAVAILABLE`.

## Handshake, auth and limits

- `Origin` must equal `APP_URL` (`allowRequest` and CORS). Handshakes are rate-limited to 20 / 60 s per IP (`TRUST_PROXY`-aware, Redis store with memory fallback).
- Client connects with `mhp_access` cookie (`Path=/`, [security.md](security.md)). Server verifies the JWT, loads the active non-blocked user from Postgres, and caps active sockets at 3 per user (`TOO_MANY_CONNECTIONS`). The socket is disconnected at the access token `exp`; `duel:join` and `duel:ready` re-check the active user (`UNAUTHORIZED` + disconnect if blocked or deleted).
- Per-socket event limit: 10 events / 1 s (`duel:error { code: 'RATE_LIMITED' }` on drop); 3 over-limit windows within 60 s disconnect the socket.
- Room `duel:<id>`: only seated players (`seat 1` or `2`) may join; non-seated users, unknown slugs, or `link` duels receive `duel:error` and disconnect.

## Events (`modules/duels/live/live.events.ts`)

Every client event is validated strictly with Zod and supports an optional `{ ok: true } | { ok: false, error }` ack.

Client → server:

| Event | Payload |
| ----- | ------- |
| `duel:join` | `{ slug }` |
| `duel:ready` | `{}` (optional) |
| `duel:answer` | `{ questionIndex (0–24), choice (0–3) }` |
| `duel:leave` | `{}` (optional) |

Server → client:

| Event | Payload / role |
| ----- | -------------- |
| `duel:lobby` | `{ slug, mySeat, expiresAt, serverNow, seats: [{ seat, name, ready, connected }] }` |
| `duel:countdown` | `{ slug, startsAt, serverNow }` (3 s; attempts created on end) |
| `duel:question` | `{ slug, index, total, topicName, scenarioText, text, options[4], endsAt, serverNow }` (30 s round; no correct key) |
| `duel:progress` | `{ slug, questionIndex, roundClosed, seats: [{ seat, name, answeredCount, score, answeredThisRound, connected }] }` |
| `duel:opponent-status` | `{ slug, seat, connected, reconnectBy, serverNow }` |
| `duel:state` | `{ slug, phase, mySeat, total, questionIndex, question, myChoice, startsAt, nextRoundAt, expiresAt, serverNow, seats, finished }` |
| `duel:finished` | `{ slug, status, reason, winnerSeat, forfeitSeat, finishedAt, myAttemptId, seats }` |
| `duel:error` | `{ code, message }` |

## Flow

1. Creator creates a live duel via REST (`waiting`, 15 min TTL, `attemptId: null`). Opponent joins seat 2 via REST.
2. Both join `duel:<id>` via `duel:join` and mark `duel:ready`; when both are ready a 3 s countdown starts (`duel:countdown`).
3. When countdown ends, both `duel` attempts are created in Postgres and round 0 starts (`duel:question`). Rounds are 30 s; next question follows 1 s after both answer or at `endsAt`. No correct-answer reveal between rounds; review is on `/natija/[attemptId]`.
4. After round 24 (or forfeit): `duel:finished` with scores and winner (more correct, then lower total answer ms with 30 000 ms per unanswered, else draw). Both attempts finish and settle in one Postgres transaction.

## State, failure and boot recovery

- Live state in Redis `mhp:duel:<id>` (TTL 1 h, refreshed on change) and active-user lock `mhp:duel:user:<userId>` (blocks 2nd active live duel, 409 `DUEL_ALREADY_ACTIVE`).
- Lobby disconnect clears `ready`. Active-play disconnect starts a 30 s reconnect window (`duel:opponent-status`; `duel:state` snapshot on return). Past 30 s or on `duel:leave`, absent seat forfeits (`win` to opponent); if both are absent, `abandoned` with no winner.
- Waiting duels expire after 15 min (in-process timer + lazy check in `GET /duels/:slug`, `POST /duels/:slug/join` and `duel:join`). Expiry always runs inside the duel lock, only while the live state is still `lobby`; sockets already in the room get `duel:error { code: 'GONE' }` and are unbound.
- Effects write Postgres first (attempts, answers, settlement), then Redis, then emit. A failed write leaves Redis and timers unchanged; the action ack is `INTERNAL` and the client may retry. A retried `duel:answer` reuses the stored choice, and stored answers are reconciled with the state at round close. A timer that fails (Redis down or a throw) is retried with exponential backoff: 1 s doubling to a 30 s cap, 10 attempts (`DUEL_LIVE_TIMER_RETRY_*`).
- If `onLiveSeatJoined` (seat-2 publish) fails after the REST join commits, the failure is logged and the join still returns 200; the first `duel:join` adds seat 2 to the live state.
- Boot recovery (`recoverOnBoot` on API start): `in_progress` live duels are finalized with current answers, marked `abandoned` (`winnerId: null`), and Redis keys deleted; past-due waiting duels expire; surviving waiting duels re-arm expiry timers.

## Client and load test

- Front: `useLiveDuel` maps `duel:error` codes to `duel.errors.live*` messages (`widgets/duel-live/model/live-error-key.ts`). On `io server disconnect` it refreshes the session and reconnects, or shows `auth_error`.
- After a live finish `DuelRoomView` keeps `DuelLiveRoom` mounted, so the forfeit notice survives the refetch. A reload shows the plain `DuelResult`: the API returns no finish reason.
- Tests: `tests/helpers/live-gateway-rig.ts` and `live.gateway.resilience.test.ts` (Postgres/Redis failures, timer retry).
- Load (50 concurrent pairs, local only): in `backend/` run `E2E_TRUST_PROXY=1 npm run e2e:server` (`TRUST_PROXY` 0 or 1, default 0; 1 lets the script's `x-forwarded-for` give each player its own IP for the per-IP limits), then `DUEL_PAIRS=50 npx tsx load/live-duel.ts`. Last run: 50 pairs, 0 failures, p95 about 1.2 s (mostly argon2 register).

## Limits

Single API process, so no adapter and in-process `setTimeout` timers (`live.timers.ts`). Multiple API processes would need the Redis adapter (new ADR).
