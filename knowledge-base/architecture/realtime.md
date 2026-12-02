# Live duel (real time)

Socket.IO on the API process, path `/socket.io`. Used only by `live` duels ([ADR 0010](../decisions/0010-duel-modes.md)). Live mode requires Redis: without it POST `/duels { mode: 'live' }` returns 503 `LIVE_UNAVAILABLE`.

## Handshake

- The client connects with its session cookie. The server verifies the access token; no token, no connection.
- One room per duel: `duel:<id>`. Only the two players may join.

## Flow

1. Creator makes a live duel (REST) and gets an invite link. Status `waiting`.
2. Opponent opens the link and joins the lobby. Each player marks ready (`duel:ready`); when both are ready a 3 s countdown starts.
3. Server sends one question at a time (`duel:question`, no correct answer). Each player answers (`duel:answer`). Rounds are 30 s.
4. Server checks, sends each player `duel:progress` (both players' counts and scores). Next question when both answered or the round timer ends. No correct-answer reveal between rounds; review is on the result page.
5. After the last question: `duel:finished` with scores and winner. Winner: more correct, then lower total answer time (30 s per unanswered), else draw. Results saved to Postgres in one transaction.

## State and failure

- Live state in Redis `mhp:duel:<id>` (TTL 1 h): players, current index, answers, timers.
- Disconnect: the player has 30 s to reconnect and resume. After that the other player wins.
- Waiting duels expire after 15 min with no opponent.
- Every event payload is validated with Zod. Events are rate-limited per socket.

## Limits

Single API process, so no adapter. If the API ever runs more than one process, add the Redis adapter (new ADR).
