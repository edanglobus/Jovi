# Shape: `@jovi/tokens` (B338)

Backlog row B338. Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved by
Edan), ADR 0022, B337 spike report (`2026-12-22-0200-ui-v4-spikes/spike-report.md`: Uniwind
free and one shared `theme.css` both pass). Phase 1 of the plan: tokens, CI green, no screen
change.

## What we build

A new package `packages/tokens` (`@jovi/tokens`), one source for the v4 look (Ledger v4.4):

- **Source**: DTCG JSON (format 2025.10) in `packages/tokens/src/json/`: `color.tokens.json`,
  `radius-space.tokens.json`, `type.tokens.json`. Two tiers: primitive (`brand`, `gray`,
  `green`, `orange`, `red`, `white`) and semantic (aliases like `{gray.900}`). Code is the
  source of truth, not Figma (research.md, "Tokens first")
- **Generator**: a small TypeScript writer in the package (`pnpm --filter @jovi/tokens tokens`)
  that reads the JSON and writes two committed files, like the web's `tokens.css` today:
  - `src/theme.css`: Tailwind v4 `@theme { --*: initial; ... }` with hex and px only, no
    `oklch`, no `rem`, `--spacing: 4px` (the spike's shape, it works on web and native)
  - `src/tokens.ts`: the same values as typed plain data (`tokens.color`, `tokens.radius`,
    `tokens.space`, `tokens.text`, `tokens.font`), semantic and primitive kept apart
- **Contrast check**: `src/contrast.ts` (WCAG 2.x relative luminance) plus the list of pairs the
  design uses (`src/contrast-pairs.ts`). A vitest test fails CI when a pair is under its bar
  (4.5:1 text, 3:1 non-text). CI already runs `pnpm test`, so no workflow change
- **Old names keep working**: the v3 values in `packages/shared/src/tokens.ts` (`colors`,
  `space`, `radius`, `textStyles`, `typography`) move into `@jovi/tokens` as `legacy.ts`,
  unchanged. `packages/shared/src/tokens.ts` becomes a re-export of them plus `tokens` (v4).
  Every screen, the web `tokens.css` and every visual baseline stay byte for byte the same.
  B355 deletes the legacy set

Why our own writer and not a dependency: Terrazzo / Style Dictionary would add a
build tool for about 100 lines of mapping; the DTCG subset here is color, dimension, number,
fontFamily, fontWeight and typography. If later rows need more (dark mode, shadows), switching
to Terrazzo is a drop-in for the writer, the JSON stays.

Not loaded anywhere yet: `theme.css` is not imported by `apps/web` or `apps/mobile` in this row.
The spike found that the web's unlayered `tokens.css` beats Tailwind's `@layer theme`, so B341
(web) and B349 (phone) switch to `theme.css` and drop the old names in one step.

## Values (from the repo, Figma not called)

Read from `design/v4/foundations.png` and `design/v4/components.png` by sampling the swatch and
component pixels (the PNG hex **labels** under the gray and status swatches are stale, from
before Ledger v4.4; the swatch fills match `shape.md` and ADR 0022, so the fills win).

| Group        | Values                                                                                                                                                                                              | Source                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| brand 25-800 | 25 `#F5F8FF`, 50 `#EFF4FF`, 100 `#D1E0FF`, 200 `#B2CCFF`, 300 `#84ADFF`, 500 `#2970FF`, 600 `#155EEF`, 700 `#004EEB`, 800 `#0040C1`                                                                 | foundations.png swatches (fills = labels)                |
| gray 25-900  | 25 `#FBFAF8`, 50 `#F7F6F3`, 100 `#F1EFEA`, 200 `#E6E3DC`, 300 `#D6D2C9`, 400 `#9A9FA8`, 500 `#6F7682`, 600 `#5A6270`, 700 `#3B4350`, 800 `#1B2B40`, 900 `#0E1B2B`                                   | foundations.png fills; 800 from the hover Primary button |
| green        | 50 `#ECFDF3`, 500 `#12A36E`, 700 `#0B7A55`                                                                                                                                                          | foundations status; 700 = `money/positive` (ADR 0022)    |
| orange       | 50 `#FFFAEB`, 500 `#D9822B`, 700 `#B54708`                                                                                                                                                          | foundations status; 700 = Badge warning dot              |
| red          | 50 `#FEF3F2`, 500 `#D14343`, 600 `#D92D20`, 700 `#B42318`                                                                                                                                           | foundations status; 600/700 = Destructive button / press |
| radius       | badge 6, control 8 (input), card 12 (card, menu, table), sheet 16 (dialog, sheet, phone list), phoneCard 24, full 9999 (buttons, avatars)                                                           | foundations.png "Radius", shape.md                       |
| space        | `--spacing: 4px`; steps 4, 8, 12, 16, 20, 24, 32, 40, 48                                                                                                                                            | 4 px grid of v3 and the B337 spike (see Missing)         |
| text (Inter) | display 36/44 600 -2%, heading1 30/38 600 -2%, heading2 24/32 600 -1.5%, title 18/28 600, body 16/24 400, bodySmall 14/20 400, label 14/20 600, caption 12/18 500, largeTitle 34/41 700 -2% (phone) | foundations.png "Type", shape.md                         |

Semantic (names follow `shape.md` where it gives them; others are repo choices):

| Name                                                                                        | Value                                               |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `bg/page`, `bg/surface`, `bg/hover`, `bg/selected`                                          | gray/50, white, gray/50, gray/100                   |
| `border/default`                                                                            | gray/200                                            |
| `text/primary`, `text/secondary`, `text/tertiary`                                           | gray/900, gray/600, gray/500                        |
| `text/disabled`, `text/on-action`, `text/link`                                              | gray/400, white, brand/600                          |
| `action/primary`, `action/primary-hover`                                                    | gray/900, gray/800                                  |
| `action/destructive`, `action/destructive-pressed`                                          | red/600, red/700                                    |
| `focus/ring`                                                                                | brand/600 at 24% (`#155EEF3D`), 4 px                |
| `money/positive`                                                                            | green/700                                           |
| `status/success`, `status/warning`, `status/danger`, `status/info`, `status/neutral` (dots) | green/700, orange/700, red/700, brand/700, gray/700 |
| `status/success-bg`, `status/warning-bg`, `status/danger-bg`                                | green/50, orange/50, red/50                         |

Letter spacing is stored as `em` in the JSON (`-0.02em` in `theme.css`) and as px in
`tokens.ts` (font size x em, so display -0.72), because React Native takes px.

## Missing from the repo (Figma not called, limited quota)

- **Spacing steps** of the Figma collection "Jovi v4 / Radius & Space": not in any PNG or doc.
  The 4 px grid above is a repo choice; check against Figma when B341 syncs variables
- **Figma variable names** for the semantic tier and for green/orange/red step numbers: only
  `gray/*`, `brand/*`, `money/positive`, `text/secondary`, `radius/full` are written in the repo.
  Other names here are repo choices; Figma is renamed from code later (research.md phase 2)
- **Shadows** (dialog 16, phone card 24 show one in foundations.png): no values. Not in B338
- **Phone body 17** line height, and dark mode values: not in the repo. Not in B338
- **Status colors**: foundations.png status swatches (`#12A36E`, `#D9822B`, `#D14343`) differ
  from the Badge dots in components.png (`#0B7A55`, `#B54708`, `#B42318`). The dots are what
  screens show, so semantic `status/*` uses them; the swatches stay primitives (green/orange/red 500)

## Contrast pairs (AA, checked in CI)

Ratios worked out from the values above (WCAG 2.x):

- Text 4.5:1 on `bg/surface`, `bg/page` and `bg/selected`: `text/primary` (15.1+),
  `text/secondary` (5.35+), `text/link` (4.71+), `money/positive` (4.65+)
- `text/tertiary` on `bg/surface` only (4.58). On `bg/page` it is 4.23 and fails, so it is not
  an allowed pair (question for Edan below)
- `text/on-action` on `action/primary` (17.35), `action/primary-hover` (14.32),
  `action/destructive` (4.83), `action/destructive-pressed` (6.57)
- Non-text 3:1 on `bg/surface` and `bg/page`: status dots (4.95+)
- Not checked: `text/disabled` (WCAG exempts disabled), `border/default` (1.28, decorative card
  lines), `focus/ring` (translucent)

## Questions for Edan (not blocking B338)

- `text/tertiary` gray/500 is 4.23:1 on the paper page: keep it for white cards only, or darken
  gray/500? B338 allows it only on white
- Input edge `gray/200` on white is 1.28:1; WCAG 1.4.11 asks 3:1 for a control's edge when it is
  the only cue. Decide in B342 (Input)

## Out of scope

Loading `theme.css` in either app (B341, B349), Inter files (B339), icons (B340), lint fence
(B341), shadows, dark mode, Figma variable push, deleting v3 tokens (B355).
