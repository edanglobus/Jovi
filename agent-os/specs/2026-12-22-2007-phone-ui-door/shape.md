# Shape: phone UI door on v4 (B349)

Backlog row B349. Umbrella spec `2026-12-22-0100-ui-shift-v4` (approved), ADR 0022, B337 spike
report (Uniwind free `pass`, one `theme.css` `pass`; verdicts stand, issue 612), B338 `theme.css`,
B341 (the same door for the web). The engine and the wiring only: **no screen and no component
changes its look**. Primitives are B350, the shell and sheets B351, the system font B365.

## What we build

- **Phone stylesheet** `packages/ui/src/styles.css`, published as `@jovi/ui/styles.css`: the same
  layers as the web's (`tailwindcss/theme.css`, then `@jovi/tokens/theme.css`, then
  `tailwindcss/utilities.css` with `source(none)`), plus `@import "uniwind"`. It scans `src/` without `web/`,
  tests and stories, never the app
- **Metro**: `apps/mobile/metro.config.js` (new) wraps Expo's default config in
  `withUniwindConfig`, `cssEntryFile` = the file above. `src/app/_layout.tsx` imports
  `@jovi/ui/styles.css` first. No `babel.config.js`: Expo's preset adds the worklets plugin itself
- **Types**: Uniwind's generated types file lives in `packages/ui/src` (set `dtsFile`), is
  committed, left out of Biome and reached from the door, so `className` type-checks in
  `packages/ui` from both packages. The CSS import needs a type declaration in the app (TS2882)
- **`haptic(kind)`** in `packages/ui/src/haptic.ts`, exported from `@jovi/ui`: `success`,
  `warning`, `error` (notification) and `tick` (selection), type `HapticKind`. Returns nothing,
  never throws, never waits. `expo-haptics` loads on first use, only when
  `requireOptionalNativeModule("ExpoHaptics")` finds it: an older build stays silent, it does not crash.
  No screen calls it yet (B353 is the first)
- **Press motion**: `usePressScale()` in `packages/ui/src/motion/`, the phone twin of the web's
  `PRESS_SPRING`: 97% while pressed, a 350 ms spring, off under reduced motion
  (`ReduceMotion.System`). Internal to `packages/ui`, **not exported**, first used by B350's Button
- **Storybook**: `.storybook/main.ts` adds `uniwind/vite` and the worklets Babel plugin
  (`pluginReactOptions.babel`; without it a press does nothing). `.storybook/phone.css` imports the phone
  stylesheet and also scans `src/foundations`. One story, `Foundations/Phone door`: a box with no text,
  styled by classes, that presses
- **Lint fence, phone part** (promised by B341): inline `style={{ }}` in `apps/mobile/src` warns
  (6 today); `className` in `apps/mobile/src` is an error, because the app is not scanned, so the class
  would type-check and silently do nothing. `biome.json` lets `apps/mobile/metro.config.js` import Uniwind

## React Native Reusables

RNR is code we copy in per component, not a package, so its base here is Uniwind plus the v4 theme.
B350 adds `@rn-primitives/*` with the first primitive that needs one, and moves `cn` from `src/web/cn.ts` to a
folder both doors may import (the web folder is in another open PR today). No unused dependency lands here.

## Packages (exact versions, all MIT)

| Package                        | Version | Where                                          |
| ------------------------------ | ------- | ---------------------------------------------- |
| `uniwind` (free)               | 1.14.1  | app; `@jovi/ui` optional peer + dev            |
| `tailwindcss`                  | 4.3.5   | app (already in `@jovi/ui`)                    |
| `react-native-reanimated`      | 4.7.1   | app; `@jovi/ui` optional peer + dev            |
| `react-native-worklets`        | 0.13.3  | app; `@jovi/ui` optional peer + dev            |
| `expo-haptics`                 | 58.0.8  | app; `@jovi/ui` optional peer + dev            |
| `@react-native/metro-config`   | 0.88.2  | dev in both (else pnpm picks 0.89.0, learnings) |

- Uniwind brings `culori` (MIT, ships in the app) and `lightningcss` (MPL-2.0, build time only, not shipped)
- `expo` becomes an optional peer of `@jovi/ui`. The web install must stay free of React Native
- Uniwind patches Metro's own code, so it must get the same Metro as Expo (0.88.2 today). Do not add
  `metro` to a `package.json`: a second copy still exports fine but breaks live reload of styles

## Native change (say it in the PR)

- Reanimated and Worklets are **already** linked into today's builds: pnpm installs them as peers of
  Expo Router, at 4.8.1 and 0.14.1. This pins them to the versions Expo SDK 58 expects
- `expo-haptics` is the one new native module. Android's `VIBRATE` permission is already in the
  manifest; no new permission, no prompt, no config plugin
- `eas.json` and `app.json` do not change; all three profiles build as before. Installed builds keep
  working, also a dev build against new code: nothing in this PR loads Reanimated at start and
  `haptic()` checks first. **Before B350 merges, make a new development build**: it loads Reanimated, and
  Worklets stops the app when its JS and native versions differ

## Bundle size (measured for this spec in a throwaway copy)

`expo export`, iOS Hermes file. Android is within 0.1% of it.

| Bundle                                                 | Size    | Against today |
| ------------------------------------------------------ | ------- | ------------- |
| Today                                                  | 5.71 MB |               |
| + Uniwind and the theme                                | 5.99 MB | +5.0%         |
| + Uniwind, haptics and Reanimated (what B350 will ship) | 7.06 MB | +23.7%        |
| Spike report, Reanimated and all four sheet libraries  | 7.2 MB  |               |

The umbrella gate is 10% on web JS and on phone cold start; the spike set no number for the phone bundle.
**Budget here: at most 10% over today.** B350 will pass 10% because of Reanimated, which ADR 0022 chose:
its spec must say so, and cold start on a real phone (still not measured) decides at B355.

## Checked before writing this

In a throwaway copy: iOS and Android export; one copy of React Native, Expo, Uniwind, Reanimated and
Worklets in the bundle; all 44 phone and web stories pixel-identical with and without Uniwind in
Storybook; a class-styled box shows the theme's values and presses to 0.97. Not checked: a real phone, an
iOS native build. Every React Native component now goes through Uniwind's thin wrapper, so list scroll
speed also waits for the phone check (B355).

## Out of scope

Primitives, `cn` for the phone, `@rn-primitives/*` (B350); tab bar, large titles, `formSheet` sheets
(B351); system font (B365); haptic calls in screens (B352-B354); moving screens off the v3 names and
deleting them (B350-B355); dark mode; a CI job that exports the app.
