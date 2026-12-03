---
name: new-component
description: Adds a UI component to the MyHuquqPro front in the right FSD place — shadcn primitive, shared composite, entity, feature or widget UI — one component per file, typed props, tests. Use when a new reusable or slice-specific component is needed.
argument-hint: <component and where it is used>
---

# New component

1. **Place:**
   - shadcn primitive → `npx shadcn@latest add <name>` from `front/` (lands in `src/shared/ui/`). Align imports and run lint.
   - Reusable, domain-free composite → `src/shared/ui/<name>.tsx`.
   - Shows one business entity (question option, topic card) → `src/entities/<entity>/ui/`.
   - One user action (answer question, redeem code) → `src/features/<feature>/ui/`.
   - Self-contained page block (header, leaderboard) → `src/widgets/<widget>/ui/`.
   - Used by one view only → keep it in that view slice; promote on the second use.
2. **Server or client:** server component by default; `'use client'` only for state, effects or handlers, as low in the tree as possible.
3. **One component per file.** Props as a `type`, no `any`. Logic in a `model/use-*.ts` hook.
4. **Style:** tokens and type scale only; variants with cva inside the component file. No `dark:`, no emoji, icons only where they add meaning.
5. **A11y:** labels, `aria-label` on icon-only buttons, keyboard reachable, visible focus, colour never the only signal.
6. **Export** through the slice `index.ts` (not needed for `shared/ui`).
7. **Test** behaviour with Testing Library: roles, labels, off, loading, error.
8. **Docs:** a `shared/ui` component goes into `knowledge-base/design-system/components.md`.
