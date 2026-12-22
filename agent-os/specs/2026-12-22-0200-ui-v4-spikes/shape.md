# Shape: UI v4 spikes and baselines (B337)

Row B337 of the UI shift v4 (umbrella spec `2026-12-22-0100-ui-shift-v4`, ADR 0022). Phase 0 of
`research.md`: decide the phone engine and measure today's speed before any screen moves.

## What this row makes

1. **Spike report** (`spike-report.md`, this folder). Four spikes, each with a verdict `pass`,
   `fail` or `needs phone`, the reason, the versions and the exact commands:
   - **Uniwind (free) on Expo SDK 58 / RN 0.88**: a throwaway copy of `apps/mobile` (in `/tmp`,
     never committed) with `uniwind` + `tailwindcss` v4 and one test screen using `className`.
     Check: `expo export --platform ios --platform android` bundles, and the bundle holds the
     theme's hex values
   - **One shared `theme.css`**: the same file (Tailwind v4 `@theme`, hex and px only, no
     oklch, no rem) feeds a Vite web build and the native export above with the same values
   - **Sheet pick**: Expo Router `formSheet` (react-native-screens), `@gorhom/bottom-sheet` 5,
     TrueSheet, `@expo/ui` BottomSheet. Compared on peer deps for RN 0.88 + Reanimated 4, bundles
     in the export, detents + grabber, Cancel on the left, new dependencies. One pick; the feel
     on a real phone stays `needs phone`
   - **Inter embedded at build time**: `expo-font` config plugin in the throwaway copy;
     `expo prebuild --no-install --clean` puts the files in Android `assets/fonts` and iOS
     `UIAppFonts`
   - On a Uniwind or `theme.css` fail: the report says B349-B354 use the `tokens.ts` +
     `StyleSheet` fallback (umbrella gate), and no row is blocked
2. **Performance baseline tool** (`scripts/perf/`, Node `.mjs` like `scripts/load/`):
   - `pnpm perf:web`: builds nothing itself; reads `apps/web/dist` (after
     `pnpm --filter @jovi/web build`) for bundle size, serves it on localhost, loads `/login`
     in Chromium 5 times for LCP, takes the screenshots. Chromium only from
     `PLAYWRIGHT_CHROMIUM_PATH` (never `playwright install`), through the repo's pinned Playwright
     (1.66.0), borrowed from `packages/ui` (a root `playwright-core` devDependency made pnpm
     10.28 rewrite unrelated lockfile lines, so the build dropped it)
   - Fixed throttle, the Lighthouse mobile preset: 390x844, 4x CPU slowdown, 150 ms RTT,
     1.6 Mbps down, 750 kbps up, cache off, a fresh context per load
   - `--save` writes `scripts/perf/baseline.json`; `pnpm perf:compare <run.json>` checks a new
     run against it with the umbrella gate (10%, 60 fps). B355 re-runs it
   - Phone cold start and job list fps need a real phone: `baseline.json` holds `null` with
     `how: "manual"`, and `scripts/perf/README.md` gives the steps (release build, median of 5;
     Android `adb shell am start -W`, iOS Instruments App Launch; fps from `dumpsys gfxinfo` or
     the Perf Monitor on the job list). Edan or a run with a phone fills them in later
3. **Screenshots of today**: web `/login` at 1440x900 and 390x844 in `visuals/before/`. Phone
   components already have baselines in `packages/ui/visual/__screenshots__`. Signed-in screens
   need the API: each moving row (B345-B354) takes its own before shot (umbrella gate)

## Choices

- Spike code is never committed: `apps/mobile`, `packages/ui` and the app lockfile entries stay
  as they are. B338+ add what the report picks
- The LCP page is `/login`: it is the first page every owner sees and needs no API. The run
  blocks every request to `/v1/**` and other origins, so it sends no real call and saves no
  token or business data
- No CI job in this row: the tool runs by hand (it needs a stable machine). A CI bundle-size
  check can come with B355

## Out of scope

- Real phone numbers (cold start, list fps): manual step, not invented
- Adding Uniwind, RNR, a sheet library or Inter to the apps (B338-B354)
- Signed-in web screens and phone screen screenshots (each moving row)
- Any change to how the apps look or behave
