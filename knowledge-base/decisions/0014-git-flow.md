# 0014 · Git flow for now

**Context.** One developer, early stage. The owner asked to commit straight to `main` for now.

**Decision.**
- Commit directly to `main`. Small commits, `type: short description`, lowercase, no attribution trailers.
- The first commit was `#Bismillah` by the owner's request.
- Husky pre-commit and pre-push still run the gate. A red gate blocks the push.
- When others join or the app is live, switch to one branch and PR per task (new ADR).

**Consequences.** The local gate is the only gate until CI is added in plan 001.
