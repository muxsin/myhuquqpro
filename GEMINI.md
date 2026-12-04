# MyHuquqPro.uz

Law-learning platform for Uzbekistan: topic tests and a national-certificate exam simulator, a staged course, 1v1 duels, articles, video, audio, cheatsheets, Legal English, lawyer consulting, coins, PRO by manual codes, admin panel. Languages: uz (default), ru, en. Owner and developer: Muxsinjon (muxsinjon.uz). Consulting lawyer and Telegram support: Nodirbek Jalilov.

## Start here

- Docs index: `knowledge-base/README.md`. Open only the doc the task needs.
- What to build: `knowledge-base/spec/`. How: `knowledge-base/architecture/`. Rules: `knowledge-base/standards/`. UI: `knowledge-base/design-system/`.
- Current work: `knowledge-base/plans/inprogress/`, then `knowledge-base/plans/ROADMAP.md`.
- Never read `legacy/`, `knowledge-base/plans/done/`, `backend/seed/content/`, or real `.env*` files (only `.env.example`). Never read `legacy/index.html` whole: it has 300k+ char lines.
- Where code lives: `knowledge-base/codebase-map/`. Antigravity agents, hooks, skills: `.agents/plugins/myhuquqpro/`, routing in `knowledge-base/workflow/agents.md`.

## Projects

| Folder | What |
| ------ | ---- |
| `front/` | Next.js, React, TS strict, FSD, shadcn/ui |
| `backend/` | Express 5, TS strict, Postgres, Redis |
| `deploy/` | VPS setup and runbook |
| `legacy/` | Old static site, frozen |
| `knowledge-base/` | Living docs, updated with every change |

## Delegation

- The main session orchestrates: plans, briefs subagents (`invoke_subagent`), commits, pushes, asks the owner. Edits only docs, plans, `.agents/`, `.claude/`, `scripts/`, and root config.
- Never write app code in `front/` or `backend/` from the main session — delegate to `core-developer`, `api-developer`, `ui-developer`, `test-writer`, `debugger`, or `quick-tasks` per `knowledge-base/workflow/agents.md`.
- Send follow-ups to the same subagent via `send_message` so it keeps context. Subagents do not commit or push.

## Non-negotiable

- Security first. Every route: auth, permission, Zod validation, tests (401/403/422, abuse).
- Simple and minimal. No emoji anywhere. Icons only where they help, and few.
- No code comments unless truly necessary.
- Nothing may look AI-made: no filler copy, no decorative noise. Follow `knowledge-base/standards/ui-copy.md`.
- Strict TypeScript, no `any`. Constants in one place per project.
- Every user-facing string in uz, ru and en.
- Light theme only, design tokens only.
- Commits: `type: short description`, lowercase, one concern, no scope, no attribution trailers. For now commit to `main` directly.
- Secrets only in env; every env var in `.env.example`. Never read real `.env` files.
- Docs stay token-cheap: follow `knowledge-base/standards/docs.md`.
- Ask the owner when unsure. Batch questions with a recommended option.
- Talk short. Results in a line or two.
