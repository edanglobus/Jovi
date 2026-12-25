# Performance baseline (B337)

Spec: `agent-os/specs/2026-12-22-0200-ui-v4-spikes`. Measures the web and phone before the UI v4
move, so B355 can check the move made nothing slower (umbrella gate: at most 10% worse, list at 60
fps). The numbers are in `baseline.json`; run by hand on a quiet machine, not in CI.

## Web: `pnpm perf:web`

```bash
pnpm --filter @jovi/web build
PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome pnpm perf:web          # a run in scripts/perf/out/
PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome pnpm perf:web --save   # new baseline.json + screenshots
pnpm perf:compare scripts/perf/out/run-<time>.json              # against baseline.json
```

- Bundle size from `apps/web/dist/assets`: JS and CSS raw and gzip, fonts apart, no maps or images
- The first load alone (the files `index.html` names) has its own CI check, `scripts/web-bundle.mjs` (B484)
- LCP of `/login`, signed out, 5 loads, each in a fresh browser context, under the Lighthouse mobile
  preset (390x844, 4x CPU slowdown, 150 ms RTT, 1.6 Mbps down, 750 kbps up, cache off), applied
  with DevTools throttling. The median counts; fewer than 3 good loads is an error
- Every `/v1` call and every other origin is aborted: no API call, token or business data
- Chromium comes only from `PLAYWRIGHT_CHROMIUM_PATH` (never downloaded); Playwright is the repo's
  pinned one, borrowed from `packages/ui`
- `--save` also writes `/login` at 1440x900 and 390x844 to the spec's `visuals/before/`
- Compare across the same machine only: LCP depends on the CPU

## Phone: by hand, needs a real phone

Both values stay `null` with `"how": "manual"` until someone measures them. Never guess.

**Cold start** (`phone.coldStartMs`): a release build (`eas build --profile preview` or a local
release build, never the dev client), the app killed between runs, median of 5.

- Android: `adb shell am force-stop app.jovi.mobile.dev`, then
  `adb shell am start -W -n app.jovi.mobile.dev/.MainActivity` and read `TotalTime`
- iOS: Xcode Instruments, the App Launch template, on the release build; read the time to the
  first frame

**Job list fps** (`phone.jobListFps`): the same release build, signed in with a test business that
has 50+ jobs, scroll the job list up and down for 10 s.

- Android: `adb shell dumpsys gfxinfo app.jovi.mobile.dev reset`, scroll, then
  `adb shell dumpsys gfxinfo app.jovi.mobile.dev` and work out fps from the frame count and janky frames
- Either platform: the React Native Perf Monitor (dev menu) shows UI and JS fps; write the lowest
  steady UI value

**Save them** in `scripts/perf/baseline.json`, with the phone and build named:

```json
"phone": {
  "coldStartMs": { "value": 820, "device": "Pixel 8", "build": "1.4.0 (release)" },
  "jobListFps": { "value": 60, "device": "Pixel 8", "build": "1.4.0 (release)" }
}
```

`pnpm test:scripts` checks the shape. `pnpm perf:compare` says `incomplete` while a phone value is
`null`, never `pass`.
