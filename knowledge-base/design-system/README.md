# MyHuquqPro design system

Calm, minimal, human-made. Cobalt and flag green on a light canvas, Geologica, shadcn/ui ([ADR 0005](../decisions/0005-design-language.md)). Components and shapes follow the owner's reference kit; colours, font and content are MyHuquqPro's own.

## Principles

1. White cards with a border on the light canvas. No decorative shadows, gradients or illustrations for their own sake.
2. One primary action per screen state. Everything else soft, secondary or ghost.
3. Content first: questions, answers and articles are the interface. Generous line height, short line length (max 72ch for reading).
4. Every state designed: default, hover, pressed, focus, off, loading (same size), empty, error, locked (PRO).
5. Colour is never the only signal: correct/wrong also get an icon and text.
6. Three languages; layouts survive the longest (Russian) text.
7. Gentle motion: colour changes 300 ms ease-out; respects reduced motion.

## Closed rules

- Light theme only. No `dark:` classes.
- Tokens and type-scale classes only; no raw colours, sizes or radii in features.
- One component per file in `front/src/shared/ui/`. New looks become variants (cva), not one-off classes.
- Icons: lucide-react 18–20px, only where they add meaning. No emoji, ever.
- Copy follows [ui-copy.md](../standards/ui-copy.md).

Docs: [tokens.md](tokens.md) · [components.md](components.md) · [patterns.md](patterns.md)
