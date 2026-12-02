# 0005 · Design language

**Context.** The owner chose "Cobalt and flag green" after several rounds and wants a minimal, human-made look.

**Decision.**
- Light theme only. Primary cobalt `#1E3A8A`, accent flag green `#16A34A`, canvas `#F7FBF8`.
- Font Geologica (Latin + Cyrillic), self-hosted through `next/font`.
- Components and shapes from the owner's reference kit (shadcn/ui new-york): white cards with border on the canvas, 20px card radius, 10px control radius.
- Icons: lucide, 18–20px, only where they help. No emoji anywhere.
- Banned colors: `#B8860B #A3E635 #7A1F35 #0E9AA7 #F0643C #F59E0B #7C3AED #4D7C0F #DB2777`.

**Consequences.** Tokens only, no raw colors in features. Details in `design-system/`.
