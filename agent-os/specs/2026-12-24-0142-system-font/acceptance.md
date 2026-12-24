# Acceptance: system font on Apple devices (B365)

Each line becomes one test with the same words. Tests are written before code.

## Tokens (`packages/tokens/src/build.test.ts`, `phone-font.test.ts`, `packages/shared/src/tokens.test.ts`)

- [x] Given the JSON, when the writer runs, then `--font-sans` in `theme.css` and `tokens.font.sans` are both
      `-apple-system, BlinkMacSystemFont, "Inter", ui-sans-serif, system-ui, sans-serif`
- [x] Given the font stack, then the Apple names come before Inter, and `system-ui` and `ui-sans-serif` come
      after it, so Windows and Android show Inter
- [x] Given `phone-font.ts` and `phone-font.ios.ts`, then the first is "Inter" and the iOS one is "system-ui"
- [x] Given `tokens.text` and `textStyles`, then every style has the family of `phone-font.ts`, one name and
      never a list, and keeps its size, weight, line height and letter spacing; `numberXl` and `numberL` keep
      `fontVariant: ["tabular-nums"]`
- [x] Given `typography`, then it is `{ fontFamily: <the font stack>, minSize: 12 }`

## Web (`apps/web/src/styles/fonts.test.ts`, `css-variables.test.ts`)

- [x] Given the tokens, when `toCssVariables` runs, then `--font-family` is the font stack, the same value as
      `--font-sans`
- [x] Given `apps/web/index.html`, then it has no font preload, so an Apple device never downloads Inter
- [x] Given `apps/web/index.html`, then `#root` holds one word that is hidden (`visibility: hidden`,
      `aria-hidden`) and set in `var(--font-family)`, so other devices ask for Inter before the script runs
- [x] Given `fonts.css`, then Inter is still one self-hosted `@font-face` with `font-display: swap`, and table
      cells and `[data-money]` still use tabular numbers

## Phone (`apps/mobile/src/features/shell/fonts.test.ts`, `scripts/phone-ui-metro.test.mjs`)

- [x] Given `apps/mobile/app.json`, then the `expo-font` plugin lists no font for iOS, and for Android family
      "Inter" with one file per weight of the v4 type scale, and every listed file exists
- [x] Given the phone `styles.css` turned into native styles, then `font-sans` is the one family `system-ui` on
      iOS and `Inter` on Android, the same names as `phone-font.ios.ts` and `phone-font.ts`
- [x] Given the same output, then `text-title` has weight 600 and `font-[500]` weight 500 on both, with no family
      of their own, so weights come from `fontWeight`

## License (`apps/web/src/styles/fonts.test.ts`)

- [x] Given the files git tracks, then no font file is named San Francisco or SF Pro

## Checked by hand (in the PR, not tests)

- [x] Built web in Chromium with a plain font setup: Inter is downloaded and used, and asked for before the
      app's script has run. With an installed font put first in the stack (what an Apple device sees), Inter is
      not downloaded. The hidden word is gone after the first render
- [x] `expo export` for iOS and Android: `textStyles` say `system-ui` in the iOS bundle, `Inter` in Android's
- [x] Storybook baselines pass with no new picture

## Permissions

- None: no route, no data, no role

## Out of scope

- The invoice PDF (keeps Inter), mails and the API's own small pages
- Sizes, weights and spacing; Inter Display; non-Latin web subsets
- A look on a real iPhone and Mac: this run has neither. Worth a glance at the next preview build
