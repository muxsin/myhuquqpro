# Git standards

- Commit to `main` directly for now ([ADR 0014](../decisions/0014-git-flow.md)).
- Commits: `type: short description`. Types: feat, fix, refactor, test, docs, style, perf, chore, ci, build. Lowercase, no scope, no trailing period, ≤ 72 chars. No trailers (`Co-Authored-By`, `Signed-off-by`, "Generated with"). Checked by commitlint.
- One concern per commit (schema → service → routes → tests → docs).
- Push after each finished step. Never force-push `main`, never skip hooks, never commit `.env`.

## Hooks (Husky)

| Hook       | Runs |
| ---------- | ---- |
| pre-commit | block env files; secretlint; Prettier + ESLint on staged files; typecheck of changed projects |
| commit-msg | commitlint |
| pre-push   | refuse deleting or rewriting `main`; clean tree; `scripts/gate.sh changed`: typecheck, lint, related tests, build, audit, mapped E2E, script checks when `deploy/` or `scripts/` shell files changed |
