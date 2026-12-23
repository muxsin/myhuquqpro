# Tokens

Defined once in `front/src/app/styles/globals.css` (`:root` + Tailwind v4 `@theme inline`). Features use the semantic names only.

## Colour

| Token               | Value     | Use                                    |
| ------------------- | --------- | -------------------------------------- |
| `canvas`            | `#F7FBF8` | Page background                        |
| `card` / `popover`  | `#FFFFFF` | Cards, dialogs, menus                  |
| `foreground`        | `#10203F` | Body text                              |
| `muted-foreground`  | `#56657F` | Secondary text                         |
| `placeholder`       | `#8A96AD` | Placeholders                           |
| `border`            | `#E1ECE5` | Card and table lines                   |
| `input`             | `#CAD6CF` | Field borders                          |
| `secondary`         | `#EEF2F0` | Grey buttons, tracks, filled search    |
| `secondary-hover`   | `#E1E8E4` |                                        |
| `primary`           | `#1E3A8A` | Main actions, links, active states     |
| `primary-hover`     | `#182F70` |                                        |
| `primary-press`     | `#132559` |                                        |
| `primary-soft`      | `#EEF2FB` | Active nav, chips, soft buttons, info  |
| `primary-soft-hover`| `#DCE4F5` |                                        |
| `accent`            | `#16A34A` | PRO, progress fills, brand "Pro"       |
| `accent-hover`      | `#15803D` |                                        |
| `accent-soft`       | `#DCFCE7` | PRO chips; text on it `#166534`        |
| `success`           | `#16A34A` | Correct answer (soft `#F0FDF4`, text `#166534`) |
| `destructive`       | `#DC2626` | Wrong answer, delete (soft `#FEF2F2`, text `#B91C1C`) |
| `warning`           | `#B45309` | Timer low, PRO ending (soft `#FEF3C7`, text `#92400E`) |
| `ring`              | `#1E3A8A` at 45% | Focus ring, 3px                 |

Scales for charts and rare cases: cobalt 50–900 `#EEF2FB #DCE4F5 #B9C8EB #8AA2DA #5577C2 #2E4FA3 #1E3A8A #182F70 #132559 #0D1A40`; green = Tailwind green 50–900.

Banned anywhere: `#B8860B #A3E635 #7A1F35 #0E9AA7 #F0643C #F59E0B #7C3AED #4D7C0F #DB2777`.

## Type (Geologica)

| Class            | Size / weight / line height |
| ---------------- | --------------------------- |
| `text-h1`        | 48 / 600 / 1.2 (mobile 32)  |
| `text-h2`        | 32 / 600 / 1.25 (mobile 26) |
| `text-h3`        | 24 / 600 / 1.3              |
| `text-subtitle-l`| 20 / 600 / 1.35             |
| `text-subtitle-m`| 18 / 600 / 1.4              |
| `text-body-l`    | 16 / 600 / 1.5              |
| `text-body-m`    | 16 / 500 / 1.5              |
| `text-body-s`    | 16 / 400 / 1.5              |
| `text-body2-m`   | 14 / 500 / 1.45             |
| `text-body2-s`   | 14 / 400 / 1.45             |
| `text-label-m`   | 12 / 600 / 1.4              |
| `text-label-s`   | 12 / 400 / 1.4              |
| `text-caption`   | 11 / 600 / 1.3              |
| `text-reading`   | 18 / 400 / 1.7 (articles, lectures) |

Digits in scores and timers use `tabular-nums`.

## Shape and depth

- Radius: `sm` 6, `md` 8, `control` 10, `xl` 14, `card` 20, pill.
- Cards: border, no shadow. Shadows only on `popover` (`0 2px 10px rgb(0 0 0/.1)`) and `toast` (`0 4px 20px rgb(0 0 0/.08)`).
- Spacing: 4 px grid. Page gutter 16 (phone), 24 (tablet), 32 (desktop). Max content width 1520; reading width 720.
- Breakpoints: 390 phone, 768 tablet, 1024 desktop, 1440 wide. `xs` (360) only steps a large heading down on narrower phones (`text-h1 max-xs:text-h2`); breakpoints go in `@theme`, not `:root`, or their variants are not generated.
