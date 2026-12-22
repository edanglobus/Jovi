# Acceptance: `@jovi/tokens` (B338)

Each line becomes one test with the same words. Tests: `packages/tokens/src/*.test.ts`,
`packages/shared/src/tokens.test.ts` (kept, unchanged lines). Values: `shape.md`.

## DTCG source

- [ ] Given every file in `packages/tokens/src/json/`, when it is read, then each token has a
      `$value` and a `$type` (own or from its group) of `color`, `dimension`, `number`,
      `fontFamily`, `fontWeight` or `typography`, and every `{alias}` points to a token that exists
- [ ] Given the primitive colors, when read, then brand, gray, success, warning and error hold exactly
      the hex values of the `shape.md` table (uppercase `#RRGGBB`)
- [ ] Given a semantic color, when read, then it is an alias to a primitive, never a raw hex
      (except `focus/ring`, brand/600 at 24% as `#155EEF3D`)
- [ ] Given the Figma variable export of node 288:230, when the semantic colors are resolved, then
      `text/primary` `#0E1B2B`, `text/secondary` `#3B4350`, `text/tertiary` `#5A6270`,
      `text/quaternary` `#6F7682`, `bg/surface` `#FFFFFF` and `border/default` `#E6E3DC`

## theme.css

- [ ] Given the JSON, when the writer runs, then `theme.css` is one Tailwind v4 `@theme` block
      that starts with `--*: initial;` and sets `--spacing: 4px`
- [ ] Given `theme.css`, then every color is hex, every size is px (letter spacing in em), and it
      holds no `oklch`, no `rem` and no `var(` alias left unresolved
- [ ] Given a semantic color, when written, then its variable is `--color-<group>-<name>` (e.g.
      `--color-text-primary: #0E1B2B`) and holds the resolved primitive value
- [ ] Given a text style, when written, then it gives `--text-<name>` (font size), and
      `--text-<name>--line-height`, `--text-<name>--font-weight`, `--text-<name>--letter-spacing`
      when the style has them, and `--font-sans: Inter`
- [ ] Given the radius tokens, when written, then they are `--radius-badge: 6px` ...
      `--radius-full: 9999px`
- [ ] Given the committed `packages/tokens/src/theme.css`, then it equals the writer's output
      exactly; a changed JSON value fails this until `pnpm --filter @jovi/tokens tokens` is run

## tokens.ts

- [ ] Given `@jovi/tokens`, then `tokens` has `color.primitive`, `color.semantic`, `radius`,
      `space`, `text` and `font`, with the same resolved values as `theme.css`
- [ ] Given a text style with letter spacing in em, when written to `tokens.ts`, then
      `letterSpacing` is px rounded to 2 places (display 36 x -2% = -0.72)
- [ ] Given the committed `packages/tokens/src/tokens.ts`, then it equals the writer's output
      exactly; a changed JSON value fails this until `pnpm --filter @jovi/tokens tokens` is run

## Contrast check (CI)

- [ ] Given `#767676` on `#FFFFFF`, when `contrastRatio` runs, then it answers 4.54 (2 places);
      `#000000` on `#FFFFFF` answers 21 and the order of the two colors does not matter
- [ ] Given a pair list with one text pair under 4.5:1, when `checkContrast` runs, then it
      answers that pair with its names, ratio and bar; a non-text pair passes at 3:1
- [ ] Given the pairs in `contrast-pairs.ts` (shape.md "Contrast pairs"), when the test runs in
      `pnpm test`, then every pair meets its bar, and every name in the list is a semantic token
- [ ] Given `text/quaternary` on `bg/page` (4.23:1) or `bg/selected` (3.98:1), when looked up in
      the pair list, then it is not there (allowed on `bg/surface` only)

## Old names, screens unchanged

- [ ] Given `@jovi/shared`, then `colors`, `space`, `radius`, `textStyles` and `typography` still
      have the Figma values of 2026-12-12 (the existing test passes unchanged) and are the same
      objects `@jovi/tokens` exports as legacy (no second copy of a value)
- [ ] Given `@jovi/shared`, then it also exports `tokens`, the same object as `@jovi/tokens`
- [ ] Given the change, when `git diff` of `apps/` and `packages/ui/` is read, then no file
      changed, and `apps/web/src/styles/tokens.css` still equals its generated output
- [ ] Given `@jovi/tokens`, when `pnpm boundaries` runs, then it imports no other workspace
      package and no React, React Native or Node API outside its writer and tests

## Permissions

- None: no route, no data, no role. Pure design data

## Out of scope

- Loading `theme.css` in the web or phone app and retiring `tokens.css` (B341, B349)
- Inter font files and Android family names (B339), icons (B340), lint fence (B341)
- Shadows, dark mode, phone body 17 line height: values not in the repo (shape.md "Missing")
- Pushing variables to Figma; deleting the v3 legacy tokens (B355)
- Changing `text/quaternary` or input edge colors (questions for Edan in shape.md)
