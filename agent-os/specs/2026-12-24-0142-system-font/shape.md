# Shape: system font on Apple devices (B365)

Edan, 2026-12-22 (`../2026-12-22-0100-ui-shift-v4/shape.md`, Type): "Apple's system font where it exists,
Inter elsewhere". Look only: sizes, weights, line heights and spacing stay. No route, contract, table or
permission. No SF Pro file is served or bundled (Apple's license allows mock-ups only).

## What changes

| Where              | Today                               | After                                                                  |
| ------------------ | ----------------------------------- | ---------------------------------------------------------------------- |
| Web, Apple device  | Inter                               | San Francisco. Inter's file is not downloaded                          |
| Web, other devices | Inter, preloaded                    | Inter, asked for as soon as the CSS is there                           |
| iPhone app         | Inter, four files in the build      | The iOS system font, no font file in the build                         |
| Android app        | Inter, four files in the build      | The same                                                               |
| Storybook          | Inter                               | As the web: San Francisco on a Mac for class styled parts, Inter on CI |
| Invoice PDF, mails | Inter in the PDF, own list in mails | The same                                                               |

## The web stack

`-apple-system, BlinkMacSystemFont, "Inter", ui-sans-serif, system-ui, sans-serif`

- **`system-ui` comes after Inter.** The backlog row and the ui-shift-v4 spec put it before, but there it
  means Segoe UI or Roboto on Windows and Android, so Inter would never show. Checked in Chromium on Linux
  with a plain font setup: with `system-ui` first the machine's own font is used and Inter is not
  downloaded; with the stack above Inter is downloaded and used
- `-apple-system` is Safari, Firefox and every iOS browser; `BlinkMacSystemFont` is Chrome on a Mac. Both
  names mean nothing elsewhere and are skipped (seen in Chromium on Linux; no Mac or iPhone in this run)
- **One source**: `font.sans` in `packages/tokens/src/json/type.tokens.json` becomes a list (DTCG allows it).
  The writer turns it into `--font-sans` in `theme.css` and `tokens.font.sans`. `legacy.typography.fontFamily`
  is that same value, and `--font-family` in the web's `tokens.css` is written from it. `fontStack` and
  `FONT_FALLBACK` in `apps/web/src/styles/fonts.ts` go
- Tabular numbers stay: the CSS (`td`, `[data-money]`, `tabular-nums`) works for San Francisco too

## Inter is not downloaded on Apple

A `<link rel="preload">` downloads on every device, and there is no media query for the system. So the
preload goes. A browser downloads an `@font-face` file only when text on the page needs it, so `index.html`
gets one hidden word inside `#root`, in `--font-family`. Other devices ask for Inter as soon as the CSS is
read, before the app's script runs: a little later than the preload did. Apple devices already have a font for it and ask for
nothing. React clears `#root` on its first render, so nothing is left. No inline script: the CSP refuses it.

## The phone

- **`textStyles` and `tokens.text`** (plain style objects, 100+ files): the family comes from a new
  `packages/tokens/src/phone-font.ts` ("Inter") with `phone-font.ios.ts` next to it ("system-ui"). Metro
  picks the iOS file by its name; tests, web and API see "Inter". No screen changes. The writer makes
  `tokens.ts` import it. `scripts/phone-ui-metro.test.mjs` reads `tokens.ts` as text, so its `v4Tokens`
  helper has to know the name
- **Classes (`font-sans`)**: React Native takes one family, not a list. `packages/ui/src/styles.css` (phone
  only) sets `--font-sans` in Uniwind's `@variant ios` (`system-ui`) and `@variant android` (`Inter`).
  Tried: without this both phones get the whole web list as one family name
- **`system-ui` is React Native's own name** for the iOS system font (`RCTFontUtils.mm`, 0.88). It takes
  `fontWeight` (400 to 700), `tabular-nums` and Dynamic Type's size as Inter did. No per-weight families
- **`app.json`**: the `expo-font` plugin loses its `ios` list; Android's stays. Removing the files needs a new
  iOS build; an older build with the new code is fine, `system-ui` needs no file

## Decided by autopilot (small, easy to change)

- The stack order above, and `system-ui` after Inter
- The hidden word instead of the preload
- Letter spacing stays as in the tokens (-2% on titles): the ui-shift-v4 spec gives it for both fonts
- `textStyles` in Storybook on a Mac stay Inter: they are one family there, and v4 parts use classes

## Stories and pictures

No story names a font, so none changes; `.storybook/fonts.css` stays (its comment gets the new rule). Baselines
are made on Linux, where the stack gives Inter: no picture should change. A changed picture is a bug, not a
new baseline. This run's machine maps `-apple-system` to an installed Inter (`/etc/fonts`), so font checks
here need a plain `FONTCONFIG_FILE`, or they say "Inter" for every stack and never download it.

## Existing tests that change

| File                                           | What changes                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `packages/tokens/src/build.test.ts`            | `--font-sans` is the stack, not `Inter`; the `--font-` shape allows a list   |
| `packages/shared/src/tokens.test.ts`           | `typography.fontFamily` is the stack; `textStyles` still say Inter (not iOS) |
| `apps/web/src/styles/fonts.test.ts`            | No preload; the hidden word; the `fontStack` test goes with the function     |
| `apps/web/src/styles/css-variables.test.ts`    | `--font-family` is the stack                                                 |
| `apps/mobile/src/features/shell/fonts.test.ts` | No iOS files; Android as before                                              |
| `scripts/phone-ui-metro.test.mjs`              | `v4Tokens` helper only; new lines for `font-sans`                            |

## Touches

`packages/tokens`, `packages/shared/src/tokens.test.ts`, `packages/ui/src/styles.css`,
`packages/ui/.storybook/fonts.css`, `apps/web/index.html`, `apps/web/src/styles`, `apps/mobile/app.json`,
`apps/mobile/src/features/shell/fonts.test.ts`, `scripts/phone-ui-metro.test.mjs`, docs. No DB tables. Not
`packages/ui/src/components`, `packages/ui/src/web` or `apps/mobile/src/features/insights` (PR 873).
