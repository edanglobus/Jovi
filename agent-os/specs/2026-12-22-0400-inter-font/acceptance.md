# Acceptance: Inter on both apps (B339)

Each line becomes one test with the same words. Tests: `apps/web/src/styles/fonts.test.ts`,
`apps/web/src/styles/css-variables.test.ts`, `apps/mobile/src/features/shell/fonts.test.ts`,
`packages/shared/src/tokens.test.ts`, `apps/web/src/features/ui/components.test.tsx`.

> Changed by B365 (`../2026-12-24-0142-system-font`): no preload, San Francisco on Apple devices, no iOS font files, a new
> `--font-family` and `phoneFont` per platform. The lines on those below tell how it was.

## Web

- [x] Given `apps/web/public/fonts/inter-latin-wght-normal.woff2`, then it equals the file of
      the same name in `@fontsource-variable/inter` byte for byte, and the OFL license sits next
      to it
- [x] Given `apps/web/index.html`, then its head preloads `/fonts/inter-latin-wght-normal.woff2`
      with `as="font"`, `type="font/woff2"` and `crossorigin`
- [x] Given `src/styles/fonts.css`, then it has one `@font-face` for family "Inter" whose `src`
      is the preloaded URL, with `font-display: swap`, a weight range that holds every weight of
      the v4 type scale (`tokens.text`), and the package's Latin `unicode-range`
- [x] Given `src/main.tsx`, then it imports `./styles/fonts.css`
- [x] Given the tokens, when `toCssVariables` runs, then `--font-family` is
      `"Inter", ui-sans-serif, system-ui, sans-serif` and there is no `--font-mono`
- [x] Given `fonts.css`, then table cells and `[data-money]` use
      `font-variant-numeric: tabular-nums`; given a `StatCard`, then its value has `data-money`

## Phone

- [x] Given `apps/mobile/app.json`, then the `expo-font` plugin lists for iOS, and for Android as
      family "Inter", one `@expo-google-fonts/inter` file per weight of the v4 type scale
      (`tokens.text`), each Android file with its own weight, and every listed file exists
- [x] Given `apps/mobile/package.json`, then `expo-font` and `@expo-google-fonts/inter` are
      dependencies

## Tokens

- [x] Given `@jovi/shared`, then every `textStyles` entry has `fontFamily` "Inter",
      `typography` is `{ fontFamily: "Inter", minSize: 12 }`, and `numberXl` and `numberL` have
      `fontVariant: ["tabular-nums"]` (other values unchanged)

## Permissions

- None: no route, no data, no role

## Out of scope

- `theme.css` in the web (B341); new sizes on screens (B342-B354); non-Latin web subsets
