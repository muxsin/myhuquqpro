# 0010 · Duel modes

**Context.** The owner wants the duel creator to choose how the duel is played.

**Decision.**
- `link`: async. The creator plays, gets a link; the opponent opens it any time before it expires (7 days) and gets the same questions. Both scores are shown when the second finishes.
- `live`: real time over Socket.IO on the API. Both players join a room, answer the same question at the same time, see each other's progress; the first to finish all questions wins ties by time.
- The question set is fixed on the server at creation. Answers are checked on the server (0008).
- Live state lives in Redis with a TTL; final results go to Postgres. A player who drops has 30 s to reconnect, then the duel ends with the other player as winner.
- One API process, so no Socket.IO adapter is needed yet.

**Consequences.** nginx must proxy WebSocket upgrades on `/socket.io`.
