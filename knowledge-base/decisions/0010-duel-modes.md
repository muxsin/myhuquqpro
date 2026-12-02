# 0010 · Duel modes

**Context.** The owner wants the duel creator to choose how the duel is played.

**Decision.**
- `link`: async. The creator plays, gets a link; the opponent opens it any time before it expires (7 days), sees the creator's score before playing (Q13 default) and gets the same questions. The result is stored when the second finishes.
- `live`: real time over Socket.IO on the API. Both players join a room, mark ready, then answer the same question in 30 s rounds and see each other's progress. No correct-answer reveal between rounds. Ties go to the lower total answer time.
- Multiple-choice questions only (Q23 default). The question set is fixed on the server at creation. Answers are checked on the server (0008).
- Live state lives in Redis with a TTL, so live mode requires Redis; final results go to Postgres. A player who drops has 30 s to reconnect, then the duel ends with the other player as winner.
- One API process, so no Socket.IO adapter is needed yet.

**Consequences.** nginx must proxy WebSocket upgrades on `/socket.io`.
