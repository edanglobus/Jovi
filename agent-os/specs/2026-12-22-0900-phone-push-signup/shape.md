# Shape: Phone push sign-up (B359)

## Scope

The phone side of real push (B73 built the API): get this phone's Expo push token, save it
with `registerPushToken` when the person is signed in and the phone allows notifications,
remove it with `removePushToken` on sign out, create the Android channels from `pushChannels`,
and turn on the iOS time-sensitive entitlement so job offers break through Focus.

Source: backlog B359 (B73 Out of scope "Phone side"), product-spec F17 ("Ask for permission
only after an explainer screen", "iOS time-sensitive for offers, separate Android channels"),
spec `2026-12-22-1500-real-push` (routes, `pushTokenSchema`, `pushChannels`, `pushChannelOf`),
spec `2026-12-14-2140-notification-center` (B74: explainer, banner, `PhonePermission` port).

No new screen and no new words: B74's explainer ("Don't miss a job", design 20:685) is the only
place that asks the phone; this item only gives it a real adapter. Nothing here depends on
`design/` (open design PR #644 is not touched).

## The vendor behind a port

`expo-notifications` and `expo-device` are new native modules (dependency added with
`npx expo install expo-notifications expo-device` in `apps/mobile`, which runs `pnpm add` with
the SDK 58 versions; the lockfile is never edited by hand). They sit behind one port in
`features/notifications`, so the logic is plain TS tested in node with a fake:

```ts
// push-device.ts
export interface PushDevice extends PhonePermission {
  /** false on a simulator or emulator: no Expo token there. */
  isRealPhone(): boolean;
  /** Android only (no-op elsewhere): create or update one channel. */
  setChannel(
    id: PushChannel,
    channel: { name: string; importance: "max" | "high" | "default" },
  ): Promise<void>;
  /** This install's Expo push token (`ExponentPushToken[...]`). Throws when the phone can't get one. */
  token(): Promise<string>;
}
```

- `expo-push-device.ts`: the adapter. Loads lazily (`requireOptionalNativeModule`, then
  `require` inside a function, like `photos/expo-photo-device.ts`): an app built before
  `expo-notifications` has none and gets `unavailablePushDevice` (permission `unavailable`,
  never a token), so an old build keeps working. Not unit tested (vitest is pure TS).
  `token()` passes the EAS `projectId` from `expo-constants` (`expoConfig.extra.eas.projectId`).
  Importance maps to `AndroidImportance.MAX`, `HIGH`, `DEFAULT`
- `fake-push-device.ts`: for tests (records channels, asks, token calls; set permission,
  real phone, token or a thrown error)
- `use-phone-permission.ts` swaps `unavailablePermission` for the expo adapter, so the B74
  banner and explainer now read and ask the real phone

## Sign-up logic (`push-sign-up.ts`, plain TS)

`createPushSignUp({ device, register, remove, timeoutMs })` where `register` and `remove` call
`api.call(registerPushToken | removePushToken, { token })` (passed in, so the file never
imports the auth door, which pulls in React Native).

- `channels()`: on every start, each entry of `pushChannels` is set on the phone (same id, name
  and importance; Android only, before any token is asked: Android 13 needs a channel first)
- `signUp()`: runs when the tabs open (app start signed in, or right after log in), when the
  app comes back to the front, and after the explainer's "Turn on notifications" answers
  granted. Asks only `status()`, never `ask()`. Granted and a real phone: get the token, save
  it once (the same token is not sent again in the same signed-in run), remember it in memory
- `beforeSignOut()`: always removes this phone's token, also when no save answered in this app
  run (after a restart, a lost answer, permission now off): the server may still have it, and
  the remove is safe to repeat and only touches the caller's own row. The token is remembered
  once read; else a read on its way is awaited, or it is read now (never asks the phone). All
  inside 3 s, while the session still holds. No token to give, a failure, offline or a timeout
  never stops the sign out
- One save at a time: overlapping `signUp()` calls share it; a call that joined one which saved
  nothing tries once more. Each step of a sign-up is capped at 10 s, so a stuck one never blocks
  the next. Once sign out starts no new save is sent; one already sent gets 2 of the 3 s to
  land, then the remove goes out anyway
- `followSignedInRun`: the remembered token lives as long as the signed-in run. It is forgotten
  when the session ends (also a 401, which skips the before steps), the person changes, or a
  sign out finishes or fails
- Never throws, never logs the token (a fixed line and the error's name at most), never keeps
  it on disk

Wiring: `hooks/use-push-sign-up.ts` builds it with `expoPushDevice` and `api`, runs it from
`app/(tabs)/_layout.tsx` (signed-in only, like `useOutboxRounds`), listens to `AppState`
"active", and adds `beforeSignOut` through a new auth door export `onBeforeSignOut`.

## Sign out: a step before the session ends

`features/auth/sign-out.ts` today runs feature steps after `store.signOut()`, when no token is
left, so `removePushToken` would answer 401. Add `onBeforeSignOut(step)`: steps run before
`store.signOut()`, all at once, each failure only warned about (the error's name), and the sign out happens anyway. The
`onSignOut` steps (wipes) keep their place after it. A forced sign out after a 401
(`signOutIfToken`) can't call the API: the token stays until the next log in moves it (B73 risk,
accepted).

## App config (`app.json`)

- Plugin `expo-notifications` (default icon and color for now)
- `ios.entitlements["com.apple.developer.usernotifications.time-sensitive"] = true` (B73 sends
  `interruptionLevel: "time-sensitive"` for `job_offer`; without the entitlement iOS shows it
  as a normal push)
- Tested like `shell/fonts.test.ts`: a node test reads `app.json`
- Android needs Firebase (`google-services.json`) and iOS an Apple push key for a token to
  come back: both are B326 (Edan). Until then `token()` throws on a real phone and sign-up
  quietly does nothing. A dev build (`eas build --profile development`) is needed: Expo Go has
  no push on Android

## Decisions (autopilot, small and reversible)

- Token kept in memory only; a restart registers again (the API's save is idempotent)
- 3 s cap on the remove at sign out, so a slow network never holds the person on Me
- Accepted risk: a save still stuck when the sign out goes on is not aborted (the API client has
  no abort signal, and an aborted call would show the offline bar). It can land after the remove,
  or after the next person's save, and move the token back until the next save on this phone
- Accepted risk: a sign out with no network, or slower than 3 s, leaves the token on the server
  until the next log in on this phone
- Accepted risk: a token read that fails at sign out (Firebase, Apple or Expo can't be reached)
  sends no remove, so the server keeps the token and the signed-out phone can still get pushes
  until the next log in on it. B388 makes this smaller: one more read, and delivery stopped on
  the phone itself
- Channel names and grouping come from `pushChannels` as B73 left them; needs-edan #634 may
  rename them in `@jovi/shared` only, the phone follows with no change here

## Touches

`apps/mobile/src/features/notifications`, `apps/mobile/src/features/auth` (`sign-out.ts`,
`app-auth.ts`, `index.ts`), `apps/mobile/src/app/(tabs)/_layout.tsx`, `apps/mobile/app.json`,
`apps/mobile/package.json`, `pnpm-lock.yaml`, `apps/mobile/AGENTS.md`. No API, contract or
database change; no tables.

## Out of scope

See `acceptance.md`.
