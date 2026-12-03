---
id: 001
title: Set up the repo and the agent harness
status: done
depends: []
created: 2026-12-02
updated: 2026-12-03
---

# 001 · Repo and harness

## 1. Goal

The repo has its final layout, commit and push gates, and the full agent setup (settings, agents, hooks, skills, gate scripts, CI), so every later plan runs through the same loop.

## 2. Spec and decisions

ADR 0002 (layout), 0014 (commit to `main`), standards/git.md, standards/docs.md, workflow/agents.md, workflow/feature-loop.md.

## 3. Approach

Port the owner's reference harness and adapt it: names, paths (`front/` is Next.js, `backend/` uses Postgres), pushes to `main` allowed for now, attribution trailers blocked. Projects do not exist yet, so every script skips a missing project instead of failing.

## 4. Steps

- [x] `git mv` the legacy site into `legacy/` (all html, icons, manifest, robots, sitemap, verification file).
- [x] Root tooling: `package.json` (tooling only), `.editorconfig`, `.gitattributes`, `.prettierrc.json`, `.prettierignore` (`legacy/`), `commitlint.config.js`, `lint-staged.config.js`, `.secretlintrc.json`, `.gitignore`.
- [x] Husky: `pre-commit` (block `.env`, secretlint, lint-staged, typecheck of changed projects), `commit-msg` (commitlint), `pre-push` (`scripts/gate.sh changed`).
- [x] `scripts/verify.sh` (changed / all; per project: typecheck, lint, related tests, build; docs-only runs nothing; pass stamps; repo lock) and `scripts/gate.sh` (verify + `npm audit --omit=dev --audit-level=high` + mapped E2E).
- [x] `.claude/settings.json`: permissions (allow common read-only and project commands; deny reads of `legacy/**`, `knowledge-base/plans/done/**`, `backend/seed/content/**`, `**/.env*` except `.env.example`), hooks wiring.
- [x] Hooks: `session-start.sh`, `protect-paths.sh` (`legacy/`, real `.env`, gate stamps), `guard-bash.sh` (destructive git/rm, skipped hooks, force-push, attribution trailers, `.env` access), `delegate-code.sh` (main thread may not write in `front/` or `backend/` code), `post-edit.sh` (Prettier, ESLint, size warning), `stop-gate.sh` (verify changed, `.env.example` complete, docs touched with code).
- [x] Agents in `.claude/agents/` per workflow/agents.md: architect, core-developer, security-reviewer, debugger, api-developer, ui-developer, test-writer, code-reviewer, browser-tester, docs-keeper, quick-tasks. Each states its escalation rule and 15-line report format.
- [x] Skills in `.claude/skills/`: feature, new-endpoint, new-table, new-view, new-component, api-client, auth-guard, cache, design-system, sync-types, update-docs, review, progress.
- [x] `.github/workflows/ci.yml`: on push to `main` — commitlint on the pushed range, then per existing project typecheck, lint, build, audit.
- [x] `knowledge-base/codebase-map/README.md` (empty map with the format), update `knowledge-base/README.md` and `CLAUDE.md` paths.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `legacy/**` | legacy | moved |
| `package.json`, configs, `.husky/*` | root | new |
| `scripts/verify.sh`, `scripts/gate.sh`, `scripts/lib/*` | root | new |
| `.claude/settings.json`, `.claude/hooks/*`, `.claude/agents/*`, `.claude/skills/*/SKILL.md` | harness | new |
| `.github/workflows/ci.yml` | CI | new |
| `knowledge-base/codebase-map/README.md` | docs | new |

## 6. Acceptance criteria

- [x] A commit with a bad message or a `Co-Authored-By` trailer is rejected.
- [x] Staging a file containing a fake private key is blocked by secretlint.
- [x] The main thread cannot write `front/src/x.ts` or `backend/src/x.ts` (hook message shown); a subagent can.
- [x] Reading `legacy/index.html` or a `.env` file is denied.
- [x] `bash scripts/verify.sh all` exits 0 with no projects present.
- [x] `git push` to `main` runs the gate and succeeds; `git push --force` is blocked.
- [x] CI run on `main` is green.

## 7. Risks and notes

- The live legacy site is hosted elsewhere; moving files in the repo does not affect it.
- Hooks need `jq`; `session-start.sh` warns if it is missing.
- The repo mentions no other product or project by name.
- Shipped in ebe512f..458f7d5. Markdown is excluded from Prettier (unpadded tables, standards/docs.md).
