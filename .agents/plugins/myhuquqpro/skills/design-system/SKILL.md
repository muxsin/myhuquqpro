---
name: design-system
description: Loads the MyHuquqPro design system (cobalt and flag green, light only, Geologica, shadcn/ui, tokens, components, patterns, copy rules). Use whenever a task creates or changes anything visible — view, widget, component, style, state, UI text — or reviews UI. Also use to record a new token, variant or pattern.
---

# MyHuquqPro design system

Read only what the task needs:

1. `knowledge-base/design-system/README.md` — principles and closed rules
2. `knowledge-base/design-system/tokens.md` — colours, radius, type scale (source: `front/src/app/styles/globals.css`)
3. `knowledge-base/design-system/components.md` — every `front/src/shared/ui/` component and when to use it
4. `knowledge-base/design-system/patterns.md` — shells, test flow, lists, forms, states, responsive rules
5. `knowledge-base/standards/ui-copy.md` — how text is written

Never skip:

- shadcn/ui only, one component per file in `src/shared/ui/`. A new look is a cva variant in that file and a line in `components.md`.
- Tokens and type-scale classes only. No raw hex, sizes or radii. Light theme only, no `dark:`.
- One primary action per screen state.
- Data views ship loading (final size), empty, error and locked (PRO) states.
- Every string in uz, ru and en; layouts survive the longest Russian text.
- No emoji, no decorative shadows or gradients, no filler copy. Icons (lucide, 18–20 px) only where they add meaning.
- Accessible: labels, `aria-label` on icon buttons, visible focus, colour never the only signal. Respect reduced motion.
- Check 1440, 768 and 390 widths.

A new token, variant or pattern updates the matching design-system doc in the same change.
