# Acceptance: phone UI door on v4 (B349)

Each line becomes one test with the same words, unless marked (run): then the build phase runs it and
puts the result in the PR.

## Stylesheet and Metro

- [x] Given `packages/ui/package.json`, then it exports `./styles.css` as `./src/styles.css`
- [x] Given the phone `styles.css` compiled by Tailwind, then it scans only `packages/ui/src` without
      `web/`, tests and stories, and `bg-blue-500` makes no class (Tailwind's palette is off)
- [x] Given `apps/mobile/metro.config.js` and the phone `styles.css` turned into native styles by its
      transformer for iOS and for Android with a class-styled file in the scan, then
      `--color-text-primary` is `#0e1b2b`, `--color-bg-surface` is `#ffffff`, `rounded-card` is 12 and
      `p-4` is 16, the same values as `tokens`
- [x] Given the same output, then `text-large-title` is 34 with line height 41, weight 700 and letter
      spacing -0.68, as `tokens.text.largeTitle`
- [x] Given Metro's resolver from `metro.config.js`, when a file in `packages/ui/src` or
      `apps/mobile/src` imports `react-native`, then it gets Uniwind's components
- [x] Given `apps/mobile/src/app/_layout.tsx`, then its first import is `@jovi/ui/styles.css`
- [x] Given `expo export` for iOS and Android, then both bundles build and the iOS source map holds one
      copy each of `react-native`, `expo` and `uniwind` (run)

## Haptics

- [x] Given `haptic("success")`, `haptic("warning")` and `haptic("error")`, then the phone plays the
      notification haptic of the same name
- [x] Given `haptic("tick")`, then the phone plays the selection haptic
- [x] Given a build without the haptics native module, when `haptic("success")` runs, then nothing plays,
      nothing throws and `expo-haptics` is not loaded
- [x] Given the phone refuses a haptic (the call rejects), then `haptic` throws nothing and leaves no
      unhandled rejection
- [x] Given `@jovi/ui`, then it exports `haptic` and the type `HapticKind`

## Press motion

- [x] Given the `Foundations/Phone door` story in a browser, when the box is pressed, then it scales to
      97%, and back to 100% when released
- [x] Given reduced motion is on, when the box is pressed, then the scale has no in-between steps
- [x] Given the `Foundations/Phone door` story, then the box has the ink background, the card radius and the
      padding its classes ask for
- [x] Given `packages/ui/src/index.ts`, then it does not export `usePressScale` or anything from
      Reanimated (so today's app does not load it)

## Screens unchanged

- [x] Given every phone and web story that exists today, when screenshotted before and after, then the
      pictures are identical (run; no baseline picture changes)
- [x] Given the change, then `apps/mobile/src/features` and today's `packages/ui/src/components` have no
      diff, and `colors`, `radius`, `space`, `textStyles` keep their values
- [x] Given `pnpm --filter @jovi/mobile test` and `typecheck`, then both pass

## Lint fence

- [x] Given `style={{ padding: 4 }}` in `apps/mobile/src`, when lint runs, then it warns (exit 0) and says to
      use `StyleSheet` or a `@jovi/ui` component; `style={styles.x}` does not warn
- [x] Given `className="p-4"` in `apps/mobile/src`, when lint runs, then it is an error that says classes work
      only in `packages/ui`; the same in `packages/ui/src` passes
- [x] Given `apps/mobile/metro.config.js` importing `uniwind/metro`, when lint runs, then it passes; the same
      import in `apps/mobile/src` still fails

## Packages, builds and size

- [x] Given `apps/mobile/package.json` and `packages/ui/package.json`, then the packages in `shape.md` have those
      exact versions, with no `^` or `~`, and the same version in both
- [x] Given `pnpm-lock.yaml`, then Reanimated, Worklets and Uniwind each have one version
- [x] Given Uniwind and Expo resolve `metro` from their own folders, then both get the same version
- [x] Given `apps/web`, then its install holds no React Native, Expo, Uniwind or Reanimated of its own
- [x] Given `apps/mobile/eas.json` and `apps/mobile/app.json`, then neither changed
- [x] Given `expo export` before and after on the same machine, then each Hermes bundle is at most 10% bigger
      than today's (run; both sizes in the PR)

## Permissions

- None: no route, no table, no role, no new phone permission. Build and look wiring only

## Out of scope

- Primitives, `cn`, `@rn-primitives/*` (B350); shell and sheets (B351); system font (B365); haptic calls in
  screens (B352-B354); removing the v3 names (B355); dark mode
- Cold start, scroll speed and how haptics feel: need a real phone (`scripts/perf/README.md`, B355)
