# Shape: Push stops when the session ends by itself (B495)

## Scope

Two gaps the B388 reviews left (PR #754, spec `2026-12-23-0009-push-follow-ups`), both in
`apps/mobile/src/features/notifications`:

1. A 401 or a session that ends by itself runs no before-sign-out step, so the signed-out phone
   still gets pushes (addresses, customer names). Now the phone stops delivery then too
2. The phone's permission dialog can still be open when the session ends. A yes after that calls
   `signUp()` with nobody signed in: it reads the token, which turns delivery back on, and sends
   a save that can only fail. Now it does nothing

No new screen, words, port method, API or database change. Source: backlog B495, product-spec F17
and 8.6.

## What stops where

- **Phone**: `device.stopDelivery()` needs no session. It is the only thing that can stop delivery here
- **Server**: `removePushToken` needs the session, so it is not tried. The person's row in
  `messaging.push_tokens` stays and the API keeps sending to it. The row goes when Expo answers
  `DeviceNotRegistered` (B73, B360), or moves to the next person who saves this token

## Change (`push-sign-up.ts`)

- New method `sessionEnded()`: takes the current run, starts a new one (as `endRun`), then
  `stopUnlessNeeded(old run)` from B388, not awaited. That already waits for a read on its way,
  skips the stop when the next person's sign-up started, and makes the next token read wait for
  the stop. Not a real phone, or the old run is `closing` (a normal sign out, which stops
  delivery itself): no stop
- `followSignedInRun`: `onPersonLeaves` calls `sessionEnded` instead of `endRun`. The
  `onSignOut` step keeps `endRun`
- New dep `isSignedIn: () => boolean` (the hook passes `sessionStore.state().status ===
  "signed_in"`). `signUp()` returns at once when false, before it marks the run `started`: a
  started run would hold back a late stop. The guard is here, not in the explainer, so it covers
  every caller

## Decisions (autopilot, small and reversible)

- One person's session turning straight into another's stops delivery too, as a sign out and
  log in would. The new person's token read turns it on again
- A yes given after another person logged in signs up that person, as their own start does

## Accepted risks

- The stop fails (Android offline) or the app is closed before it ends: pushes go on until the
  next stop, or the next log in saves the token for that person
- The next person's token read turns delivery on before their save moves the row: a push for the
  last person can land in that moment, or until a failed save is tried again
- The session is already gone when the app opens: see Out of scope

## Touches

`apps/mobile/src/features/notifications`, `apps/mobile/AGENTS.md`. No tables.
