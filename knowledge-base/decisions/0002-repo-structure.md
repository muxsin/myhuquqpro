# 0002 · Repo structure

**Context.** Front and backend need clear boundaries and their own tooling. A shared workspace adds tooling for little gain at this size.

**Decision.**
- Separate projects: `front/`, `backend/`, `deploy/`, `legacy/`, `knowledge-base/`. Root `package.json` holds repo tooling only (husky, commitlint, prettier, secretlint). npm.
- No shared package. API contracts are Zod schemas in the backend; the front mirrors them, kept equal by the `sync-types` skill and a sync test.
- Front: Feature-Sliced Design in `front/src/` with layers `app`, `views`, `widgets`, `features`, `entities`, `shared`. The FSD "pages" layer is named `views` because Next.js reserves `pages/`. Next routes live in `front/app/` as thin files that render a `views` slice.
- Backend: `src/core/` (domain-free) and `src/modules/<domain>/` (routes, controller, service, repository, schema, tests). Modules never import each other's internals.

**Consequences.** Imports are checked by ESLint boundaries rules. Contract changes touch two projects in one commit series.
