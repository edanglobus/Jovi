# Shape: Push follow-ups at sign out (B388)

## Scope

Three gaps the B359 reviews left (spec `2026-12-22-0900-phone-push-signup`, PR #646), all in
`apps/mobile/src/features/notifications`:

1. Sign out reads the token once. If that read fails, the token stays on the server and the next
   pushes (addresses, customer names) still reach a signed-out phone. Now: one more try, and the
   phone itself stops delivery, whatever the server knows
2. `setChannel` and `setButtons` have no time cap, and the hook waits for them before the
   sign-up, so a stuck one means no token is ever saved
3. The B359 `shape.md` did not name the read-fails risk (added there in this spec commit)

No new screen or words, no API, contract or database change. Source: backlog B388, product-spec
F17 (push) and 8.6 (the phone is cleaned on sign out).

## The port: `stopDelivery()`

```ts
// push-device.ts, on PushDevice
/** This install gets no remote push until token() is read again. */
stopDelivery(): Promise<void>;
```

Adapter (`expo-push-device.ts`), names checked in the installed `expo-notifications` 58.1.12
(both exported from `build/index.d.ts`), in this order:

1. `setAutoServerRegistrationEnabledAsync(false)`. Every `getExpoPushTokenAsync()` turns it on.
   Left on, a new device token is sent to Expo by itself and delivery comes back
2. `unregisterForNotificationsAsync()`, also when 1 fails or takes over 1 s (`cappedThen` in
   `step-cap.ts`, tested there). iOS:
   `unregisterForRemoteNotifications()`, no network. Android: Firebase `deleteToken()`, which can
   need the network

Reading the token again (`token()`) registers the phone and turns 1 back on, so the next log in
needs nothing new. The permission and the channels stay as they are. `unavailablePushDevice`:
does nothing. The fake records `stopDelivery` in `calls` and can fail. The adapter is not unit
tested (vitest is pure TS), as in B359.

## Sign out (`push-sign-up.ts`)

Order inside `beforeSignOut()`, all still within the same 3 s:

- Token not known: read it (or wait for the read on its way). It failed: read once more, at once,
  no pause. A failed read of an earlier sign-up does not count as a try. No retry once the 3 s
  are over
- Then the remove (as today: a save on its way gets 2 s first) and `stopDelivery()` side by side.
  The stop does not wait for the save or the remove, and runs also when both reads failed, the
  permission is off or the remove fails. Never while the token is being read: the read would turn
  delivery back on. With a known token and a read on its way, only the stop waits, not the remove
- A read still running at 3 s: the sign out goes on, and the stop runs when the read ends (at
  most its 10 s step cap), unless the next signed-in run already started a sign-up
- A read that outlives its 10 s cap can turn delivery back on after the stop: when it ends, the
  phone stops again, unless a signed-in run has started a sign-up
- The next token read, in any run, first waits for a stop on its way (at most 10 s): a late
  Android `deleteToken()` must not kill the next person's token
- Not a real phone: no read, no stop

A failed or slow stop is warned about with the error's name only, and never stops the sign out.

## Channels

Each `setChannel` and `setButtons` call gets the 10 s step cap (`STEP_TIMEOUT_MS`). Failure
handling stays: the first channel that fails or is stuck ends the channels, is warned about, then
the buttons and the sign-up go on. So the sign-up waits at most 20 s.
The hook calls `start()` (channels, then the sign-up): it skips the sign-up when that person signed
out or the session ended meanwhile. After a sign out that failed, the next time the app comes to
the front signs up again.

## Decisions (autopilot, small and reversible)

- One retry with no pause: a pause would hold every offline sign out for nothing
- `setButtons` gets the same cap: same function, same way to get stuck

## Accepted risks

- Both reads fail and the stop fails too (Android offline): the token stays until the next log in
  on this phone
- Android's old Firebase token is gone after a stop, so Expo answers `DeviceNotRegistered` for a
  server row left behind and the API drops it (B73, B360). iOS may take longer to report it, but
  the phone shows nothing
- The app is closed in the seconds between a slow sign out and its late stop: no stop
- Turning auto-registration off is stuck for over 1 s and ends only after the next person's token
  read: it stays off for them until the next read. Their token is saved, only a changed device
  token is not sent to Expo by itself

## Touches

`apps/mobile/src/features/notifications`, `apps/mobile/AGENTS.md`,
`agent-os/specs/2026-12-22-0900-phone-push-signup`. No tables.
