# Shape: GPS point on status moves (B87)

> Since B801 (2026-12-26-2200-no-location-question) location is off in the app: none of this shows until B802.

## Scope

When the person on a job taps "On the way" or "Arrived", the phone adds its GPS point to the
move if location is allowed (F3). The permission is asked with an explainer first, on the first
"On the way", never at install (design Permissions / Location / Prompt). Refused: the job still
works with no point (design Location / Denied). Mobile only.

## Routes

No new or changed API route. Used: `moveJobStatus` (B15/job-status), whose body already has an
optional `location` (`statusPointSchema`: lat, lng, accuracyMeters) that the API stores in
`job_events`.

## Decisions (autopilot, small and reversible)

- **Port with a fake**: `PhoneLocation` in `features/tech-job/status-point.ts` (status, ask,
  current point), like the notifications `PhonePermission` port. The adapter uses
  `expo-location` (foreground, "while using" only; no background permission). Tests use a fake
- **Dependency**: `expo-location` added with `pnpm --filter @jovi/mobile add` at the SDK 58
  version; `app.json` gets the `expo-location` plugin with the iOS "while using" text. A new
  native module: the dev client needs a rebuild (EAS)
- **Asked on the first "On the way", not at join**: `reference/product-spec.md` (Onboarding,
  Tech join) puts location consent in the join flow. The approved design (Permissions / Location
  / Prompt) is newer and asks on the first "On the way", with an explainer. We follow the design;
  the join flow asks for notifications only
- **New EAS dev build needed**: expo-location is a native module. Until the dev client is
  rebuilt (`eas build --profile development`), the app loads it only if `ExpoLocation` is present
  (`requireOptionalNativeModule`) and else treats location as unavailable: moves go with no point
- **When the explainer shows**: only on "On the way" while the phone says "never asked". Not now
  sends the move with no point and asks again on the next "On the way". "Arrived" never shows a
  view: it sends a point only if already allowed
- **Denied view**: on "On the way" while refused. Continue without sends the move, Open Settings
  opens the phone's settings (`Linking.openSettings`, as the notifications banner does) and sends
  nothing, so the tech taps "On the way" again after
- **Both views** show inside the job screen in place of the job (no new route), so the move,
  its job and business stay in one hook (`use-job-work.ts`)
- **The point** (On the way may use a place from the last 15 s since
  `../2026-12-26-2200-faster-on-my-way`): one reading at the move (no tracking), balanced accuracy, at most 5 s; a slow
  or failed reading sends no point. Out of range values are dropped, never sent
- **Offline**: status moves are not saved today (B94). The point is read before the move, so when
  B94 saves moves the saved body already holds it
- **Text**: through `t()` in `i18n/en.ts`. The design text promises "Customers see your arrival
  time, and <business> sees who is closest" and "Live tracking off ... without a map", which V0
  does not do (no tracking, F3). Until Edan answers, the explainer says what V0 does: the owner
  sees where you were at each status change, only while on a job. Keeps the design's layout,
  icon, two rows and buttons. Denied view: title, "You can still do this job", Open Settings row
  and buttons from the design; the "Live tracking off" warning says "The owner won't see where
  you were at each step"

## needs-edan

- The location explainer and denied texts in the design promise live arrival time and
  "who is closest" (tracking). V0 sends one point per status change only. OK to use the honest
  text above until live tracking exists?
