# Shape: Inter on both apps (B339)

Backlog row B339 (needs B338, merged in PR 614). Umbrella spec
`agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved), ADR 0022, B337 spike "Inter embed"
(pass). Phase 1 of the plan: the font, no screen redesign.

## What we build

- **Web, self-hosted**: one variable Inter file (weights 100-900, Latin subset, 48 KB woff2)
  copied byte for byte from `@fontsource-variable/inter` into `apps/web/public/fonts/` with its
  OFL license. `index.html` preloads it (`as="font"`, `crossorigin`). `src/styles/fonts.css`
  declares `@font-face` "Inter" with `font-display: swap` and the package's Latin
  `unicode-range`. No CDN, no Google Fonts call (CSP `font-src 'self'` already allows it; the
  API's web host already serves `.woff2` as `font/woff2`)
- **Web font stack**: `--font-family` in `tokens.css` becomes `"Inter", ui-sans-serif,
  system-ui, sans-serif`, so text never falls back to a serif while Inter loads. Today it says
  `"Geist"` with no fallback and no Geist file, so browsers show their default font
- **Phone, embedded at build time**: the `expo-font` config plugin lists the four static Inter
  files from `@expo-google-fonts/inter` (400, 500, 600, 700): iOS by file (family "Inter" from
  the font's name table), Android as one XML font family "Inter" with a weight per file. So
  `fontFamily: "Inter"` plus `fontWeight` picks the right file on both, with no runtime load and
  no file-name families (expo-font 58 supports `android.fonts[].fontDefinitions`; the B337 spike
  only tried the plain list, where Android's family is the file name)
- **Type scale from v4**: every `fontWeight` used by `tokens.text` (`@jovi/tokens`) has a file
  on both apps
- **Old names now say Inter**: `legacy.textStyles[*].fontFamily` and `legacy.typography.fontFamily`
  are `"Inter"`; `typography.monoFamily` ("Geist Mono", never shipped) goes away
- **Tabular numbers for money**: `legacy.textStyles.numberXl` and `numberL` (phone money and
  counters) get `fontVariant: ["tabular-nums"]`; the two phone money styles that asked for the
  mono family use tabular numbers instead. Web: table cells (`td`) and `[data-money]` get
  `font-variant-numeric: tabular-nums`; `StatCard`'s value carries `data-money`
- **Storybook**: `packages/ui/.storybook/fonts.css` registers Inter from the same web package
  (replaces `@fontsource/geist-sans`), and the visual baselines are taken again

## Sizes unchanged

Screens keep their sizes, weights, colors and layout; only the face changes. The v4 sizes move
in with each screen (B342-B354).

## Out of scope

- Loading `theme.css` (`--font-sans: Inter`) in the web: B341
- Non-Latin subsets on the web (text outside Latin falls back to the system font)
- Italic files; Inter Display; dark mode
