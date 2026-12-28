# @jovi/tokens

The design tokens, one source for web and phone (ADR 0022, spec
`agent-os/specs/2026-12-22-0300-jovi-tokens`). Pure data: imports no other workspace package,
no React, no Node API outside `scripts/` and tests (`pnpm boundaries`).

- `src/json/*.tokens.json`: the source, DTCG 2025.10. `primitive.*` (Figma `primitive/*`) and
  `semantic.*` (aliases only, Figma `text/*`, `bg/*`, ...). Code is the source of truth; change a
  value here, then `pnpm --filter @jovi/tokens tokens`
- `src/theme.css` and `src/tokens.ts` are written by that command. Never edit them; a test fails
  while they are stale. Both are left out of Biome
- Dark and the backgrounds (B671): `dark` in the JSON has a value for every `semantic` color (the
  writer fails without one), `background.<name>` only what it changes. The same command writes
  `src/looks.css` (web: load it after `theme.css`; `data-look` and `data-background` on `<html>`)
  and `src/looks.ts` (phone: `colorsFor(look, background)`). Never edit these two either.
  `looks.css` starts with a light block, so a box marked `data-look="light"` is light in a dark page (B672)
- v3 screens in Dark (B674): `legacyColorsFor(look, background)` gives the `legacy` colors, made from the v4 ones. `streetColors`:
  the street behind the phone's tabs (B676), no semantic colors
- `src/scenes` (B780): six drawings for behind the pages, as SVG text for web and phone: `drawScene`; `sceneGrounds` is the color under each. `bg/card` is `bg/surface`, 92% of it over a drawing: at 90% small words fail AA. A new one: its file, `SCENES`, the
  records in `draw-scene.ts`, `background.<name>` in the JSON, a name in both apps and in `apps/web/public/look.js`
- The Servlex look (B894, ADR 0028): `step/<step>` is a cell's color with `step/on` on it, `step/<step>-text` its words on a card or the page; `day/*` the blue
  card, the same in every look. `background.servlex` is the page while the new look is on and the person picked Clean: no choice in
  Appearance. Color, words and icon of a step: `STEP_LOOK`, `stepTexts` in `@jovi/shared`
- The page color at the top of a tab page: web `var(--color-bg-top, var(--color-bg-page))` (Clean sets no
  `--color-bg-top`), phone `bg.top`. On all but Clean in Light, links, warnings and positive money fail AA there
- `src/theme-before-dark.txt` is Light and Clean as it was before Dark. Change it only with a wanted change to `theme.css`
- Words on `bg/mascot` take `text/on-mascot`: the yellow stays in Dark, `text/primary` turns white
- `src/phone-font.ts` and `phone-font.ios.ts`: the one family the phone's style objects name (B365).
  `src/styles.css` in `@jovi/ui` says the same two names for classes; a test keeps them equal
- `src/contrast-pairs.ts`: every text/background pair the design uses. Add a pair before a screen
  uses it; `pnpm test` fails a pair under WCAG AA (4.5:1 text, 3:1 non-text)
- `text/placeholder` is Figma's value, but it fails AA (about 2.7:1 on white): don't use it for text. Placeholders
  take `text/quaternary` (B444)
- `legacy` is the v3 set screens still use through `@jovi/shared` until B355 deletes it. No new value unless Edan
  asks for a look before then (`accentFill`, the soft blue button)
- Export new things through `src/index.ts`
