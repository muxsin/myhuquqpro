# Docs standards (token budget)

The knowledge base must stay cheap to read as the project grows. An agent should reach the fact it needs in two file opens: the index, then one doc.

## Shape

- `knowledge-base/README.md` is the only entry point: one line per doc. Keep it under 80 lines.
- One topic per file. Soft cap 150 lines, hard cap 200. Over the cap, split by subtopic and add the new file to the index.
- Short lines. Tables only for real tables; no paragraphs inside table cells.
- Say a fact once. Elsewhere, link to it.
- Exact numbers and names over prose. No intros, recaps or filler.
- Tables stay unpadded (`| a | b |`). Markdown is not run through Prettier, because padding costs tokens.

## Where things go

| Kind of fact                       | Place                    |
| ---------------------------------- | ------------------------ |
| What the product does              | `spec/`                  |
| How it is built                    | `architecture/`          |
| Why a durable choice was made      | `decisions/` (ADR)       |
| How we write code, tests, commits  | `standards/`             |
| How work runs, agents, models      | `workflow/`              |
| Where code lives, file by file     | `codebase-map/`          |
| Work queue                         | `plans/`                 |

## Keeping reads small

- Finished plans move to `plans/done/`. Agents do not read `done/` (denied in `.claude/settings.json` and `.agents/plugins/myhuquqpro/hooks/protect-paths.sh`); git history keeps them.
- Seed and content data (`backend/seed/content/`) and `legacy/` are denied to reads too. Scripts read them, agents do not.
- `codebase-map/` is updated with every code change, so nobody explores the tree to find a file.
- ADRs are closed. A changed decision gets a new ADR that supersedes the old one; the old one gets one line at the top pointing to it.
- When a doc passes its cap or goes stale, `docs-keeper` compacts it in the same change.

## Language

English, plain, short sentences. Product terms stay in Uzbek where the UI uses them, with the English meaning once.
