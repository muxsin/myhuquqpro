# Codebase map

Where everything lives, so nobody explores the tree. Update it in the same change that adds, moves or removes a file, slice, module or route.

- [front.md](front.md) — web app (`front/`), added in plan 005
- [backend.md](backend.md) — API (`backend/`), added in plan 002

## Format

One table per area. One row per file or folder, one short line of purpose. Group by FSD layer (front) or module (backend). Paths relative to the project.

| Path | Purpose |
| ---- | ------- |
| `src/modules/topics/` | Topic list and counts: routes, service, repository, schema, tests |

## Repository root

| Path | Purpose |
| ---- | ------- |
| `CLAUDE.md` | Rules every Claude Code session loads first |
| `GEMINI.md` | Rules every Antigravity session loads first |
| `package.json` | Repo tooling only: Husky, commitlint, lint-staged, secretlint, Prettier |
| `.husky/` | `pre-commit` (block env files, secretlint, Prettier + ESLint on staged files, typecheck of changed projects), `commit-msg` (commitlint), `pre-push` (ref rules, clean tree, `scripts/gate.sh`) |
| `commitlint.config.js` | `type: short description`, lowercase, ≤ 72 chars, no attribution trailers |
| `lint-staged.config.js` | Secret scan of every staged file; Prettier and per-project ESLint (`lint:files`) |
| `.prettierignore` | Skips `legacy/`, seed content and all Markdown (padded tables cost tokens) |
| `.secretlintrc.json` | Recommended secretlint rules; `legacy/` ignored |
| `scripts/verify.sh` | `all` or `changed`: typecheck, lint, tests (related in `changed`), build per existing project; pass stamps in `.git/verify-pass/`, repo lock |
| `scripts/gate.sh` | Push gate: verify + `npm audit --omit=dev --audit-level=high` + E2E mapped by `front/e2e/spec-map.txt`; `GATE=full git push` runs everything |
| `scripts/check-push-refs.sh` | Pre-push: pushes to `main` allowed; deleting or rewriting `main` refused |
| `scripts/seo/check-legacy-urls.sh` | Checks 6 `.html` landings (200, no redirect, canonical), `/foo.html` 404, verification file, `robots.txt`, `sitemap.xml`, manifest, icons |
| `scripts/check-dev-frame.sh` | Checks `https://www.muxsinjon.uz/dev` returns 200 without `X-Frame-Options` or restrictive CSP `frame-ancestors` |
| `scripts/lib/verify-common.sh` | Lock, tree hash, stamps, changed files since the last pass |
| `.github/workflows/ci.yml` | `workflow_call` (called by `deploy.yml`) and PRs: commitlint on the pushed range; typecheck, lint, build, audit per existing project; `deploy-configs` job (`nginx -t`, `systemd-analyze verify`, shellcheck, `deploy/tests`); `lighthouse` job (Postgres 18 + Redis 8, seeded, LHCI mobile budgets) |
| `.github/workflows/deploy.yml` | On push to `main`: runs `ci.yml`, then, if production variable `DEPLOY_ENABLED` is `true`, builds the release on `ubuntu-24.04` and streams it over SSH. See [deployment](../architecture/deployment.md) |
| `deploy/` | VPS configs and runbook: `README.md`, `restore-drill.md`, `vps-agent-prompt.md`, `nginx/` (site + `snippets/proxy.conf`), `systemd/` (api, web, backup and weekly units and timers, `notify@`), `env/{api,web,ops,migrate}.env.example`, `postgres/roles.sql` (role grants, ADR 0018), `scripts/` (`receive-release`, `release`, `rollback`, `backup`, `backup-weekly`, `notify-telegram`, `lib`), `sudoers/`, `journald/`, `tests/receive-release.test.sh` |
| `legacy/` | Old static site, frozen; denied to agents |

Each project provides the npm scripts `typecheck`, `lint`, `lint:files`, `test:coverage`, `build`.

## Harness (`.claude/`)

| Path | Purpose |
| ---- | ------- |
| `settings.json` | Allowed commands; denied reads (`legacy/`, `plans/done/`, `backend/seed/content/`, env files); hook wiring |
| `hooks/session-start.sh` | Branch, changes, recent commits, plans in progress; warns when `jq` or root tooling is missing |
| `hooks/protect-paths.sh` | Blocks reading env files and `legacy/`, editing them, and forging gate stamps |
| `hooks/guard-bash.sh` | Blocks destructive git and rm, force push, skipped hooks, attribution trailers, env access, legacy writes, dropping data |
| `hooks/delegate-code.sh` | Main session may not write `front/{src,app,e2e}` or `backend/{src,tests,seed}`; subagents may |
| `hooks/post-edit.sh` | Prettier, ESLint, file size warnings (code > 200/300, docs > 200) |
| `hooks/stop-gate.sh` | `verify.sh changed`, `.env.example` complete against `env.ts`, docs touched with code |
| `hooks/lib-shell-writes.sh` | Detects shell commands that write a given path |
| `agents/*.md` | 11 agents, routing in [workflow/agents.md](../workflow/agents.md) |
| `skills/*/SKILL.md` | feature, new-endpoint, new-table, new-view, new-component, api-client, auth-guard, cache, design-system, sync-types, update-docs, review, progress |

## Antigravity harness (`.agents/plugins/myhuquqpro/`)

| Path | Purpose |
| ---- | ------- |
| `plugin.json` | Workspace plugin manifest (auto-discovered by Antigravity) |
| `hooks.json` | Lifecycle hook wiring (`SessionStart`, `PreToolUse`, `PostToolUse`, `Stop`) |
| `hooks/session-start.sh` | Injects branch, status, recent commits, plans in progress |
| `hooks/protect-paths.sh` | Denies `.env*`, `legacy/`, reading `plans/done/` and `backend/seed/content/`, and forging gate stamps |
| `hooks/guard-bash.sh` | Denies destructive git/rm, force push, skipped hooks, trailers, env access, legacy writes, dropping data |
| `hooks/post-edit.sh` | Formats edited code/config files with Prettier |
| `hooks/stop-gate.sh` | `verify.sh changed`, `.env.example` vs `env.ts`, docs touched with code |
| `hooks/lib-shell-writes.sh` | Detects shell commands that write a given path |
| `agents/*.md` | 11 subagents (`subagent: true`), reviewer learnings folded in, routing in [workflow/agents.md](../workflow/agents.md) |
| `skills/*/SKILL.md` | Same 13 workspace skills adapted for Antigravity |
