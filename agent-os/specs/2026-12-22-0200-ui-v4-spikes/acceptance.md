# Acceptance: UI v4 spikes and baselines (B337)

Each line becomes one test with the same words. Tests are written before code.
Sources: umbrella `2026-12-22-0100-ui-shift-v4` (acceptance "Spike gate (B337)", the performance
gate under "Gates for the whole move", `research.md` phase 0), ADR 0022. Unit tests use
`node --test` in `scripts/perf/*.test.mjs`; lines marked (run) are checked by running the tool
or the spike and are recorded in `spike-report.md` or `baseline.json`, which a test then reads.

## Bundle size (`scripts/perf`)

- [ ] Given a web `dist` with JS, CSS, font, image and `.map` files in `assets`, when the bundle is measured, then it answers raw and gzip bytes for JS and for CSS, font bytes on their own, and the file count; `.map` files and images are not counted
- [ ] Given a `dist` with no `assets` folder, when the bundle is measured, then it fails with a message that names the missing folder and nothing is written

## LCP

- [ ] Given 5 LCP readings, when they are summed up, then the answer is the median, min and max in whole ms and the count
- [ ] Given fewer than 3 readings (a load failed or showed no LCP entry), when they are summed up, then it fails instead of giving a number
- [ ] Given no `PLAYWRIGHT_CHROMIUM_PATH`, or a path with no file, when `pnpm perf:web` starts, then it stops with a message that says to set it, and downloads no browser
- [ ] Given the LCP run settings, when they are read, then they are the Lighthouse mobile preset: 390x844, 4x CPU slowdown, 150 ms RTT, 1.6 Mbps down, 750 kbps up, cache off, a fresh browser context per load, 5 loads of `/login`
- [ ] Given a load of the web during the run, when the page asks for `/v1/**` or any origin other than the local server, then the request is aborted and counted, so the run sends no real API call and saves no token or business data

## Baseline file

- [ ] Given the committed `scripts/perf/baseline.json`, when it is read, then it has `web.jsGzipBytes`, `web.cssGzipBytes`, `web.jsRawBytes`, `web.cssRawBytes` and `web.lcpMs.median` above 0, `measuredAt` as a UTC ISO time, the `commit`, the `chromium` version and the `throttle` settings (run)
- [ ] Given the phone measures `phone.coldStartMs` and `phone.jobListFps` in `baseline.json`, when they are read, then each is either a number with `device` and `build` named, or `null` with `how: "manual"`; no other shape is accepted
- [ ] Given `scripts/perf/README.md`, when it is read, then it has the manual steps for phone cold start (release build, median of 5, Android `am start -W`, iOS Instruments App Launch) and job list fps (`dumpsys gfxinfo` or Perf Monitor), and how to save them into `baseline.json`

## Compare (the gate B355 runs)

- [ ] Given a baseline and a new run, when the web JS gzip size, CSS gzip size, LCP median or phone cold start is more than 10% worse, then that metric fails and the verdict is `fail`
- [ ] Given a metric exactly 10% worse, or better than the baseline, when compared, then it passes
- [ ] Given a job list fps that rounds below 60 in the new run, when compared, then it fails
- [ ] Given a phone metric that is `null` in the baseline or the new run, when compared, then it is listed as `not measured`, and the verdict is `incomplete` (never `pass`) when every measured metric passes
- [ ] Given `pnpm perf:compare`, when the verdict is `fail` or `incomplete`, then it exits non-zero and prints one line per metric with baseline, new value and change in %

## Spikes (`spike-report.md`)

- [ ] Given the spike report, when it is read, then it has exactly four spikes (Uniwind free, one `theme.css`, sheet pick, Inter embed), each with a verdict `pass`, `fail` or `needs phone`, a reason, the versions tried and the commands run
- [ ] Given a throwaway copy of `apps/mobile` with the free `uniwind` and Tailwind v4 on Expo SDK 58 / RN 0.88, when `expo export --platform ios --platform android` runs on a test screen with `className`, then the Uniwind verdict is `pass` only if both bundles build and hold the theme's hex values, else `fail` with the error (run)
- [ ] Given one `theme.css` (`@theme`, hex and px only, no oklch, no rem), when a Vite web build and the native export both use it, then the `theme.css` verdict is `pass` only if both hold the same color and space values (run)
- [ ] Given a `fail` verdict for Uniwind or `theme.css`, when the report is read, then it says B349-B354 use the `tokens.ts` + `StyleSheet` fallback and no row is blocked
- [ ] Given the four sheet options (Expo Router `formSheet`, `@gorhom/bottom-sheet` 5, TrueSheet, `@expo/ui` BottomSheet), when the report is read, then each has peer deps on RN 0.88 + Reanimated 4, whether it bundles in the export, detents + grabber, Cancel on the left, and new dependency count, and one option is named the pick (run)
- [ ] Given Inter files in the `expo-font` config plugin of the throwaway copy, when `expo prebuild --no-install --clean` runs, then the Inter verdict is `pass` only if Android `assets/fonts` holds them and iOS `Info.plist` `UIAppFonts` lists them (run)
- [ ] Given this PR, when its files are listed, then none is under `apps/mobile`, `apps/web/src` or `packages/ui` (spike code stays in the throwaway copy) (review-time: the `spec-verifier` checks it on this PR against the PR body's file list; not in `pnpm test`, since a git diff against `origin/pre-develop` breaks later branches and CI's shallow checkout)

## Screenshots

- [ ] Given the built web, when `pnpm perf:web` runs, then `/login` is saved at 1440x900 and 390x844 as PNGs in `visuals/before/` of this folder (run)

## Permissions

- [ ] No route, table or business data: the run loads only `/login` from a local server with every API call aborted (line under LCP), and the screenshots hold no user data

## Out of scope

- Real phone numbers for cold start and list fps (manual step in `scripts/perf/README.md`)
- Adding Uniwind, RNR, a sheet library or Inter to the apps (B338-B354)
- Signed-in web screens and phone screen screenshots (each moving row takes its own)
- A CI job for the perf run (can come with B355)
