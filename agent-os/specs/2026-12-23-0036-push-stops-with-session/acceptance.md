# Acceptance: Push stops when the session ends by itself (B495)

Source: backlog B495, product-spec F17 and 8.6, spec `2026-12-23-0009-push-follow-ups`. Each line
becomes one test with the same words (vitest, fake `PushDevice`, real session store), in
`notifications/push-sign-up.test.ts`. All B359 and B388 lines stay true and their tests keep
their checks; only the shared `setUp` gets `isSignedIn`, true by default.

## The session ends by itself

- [x] Given a saved token, when a 401 or the auth client ends the session, then delivery is stopped on the phone once and no remove is sent
- [x] Given no token was read in this run or the permission is off, when the session ends by itself, then delivery is still stopped
- [x] Given a token read on its way, when the session ends by itself, then delivery is stopped only after that read ended and nothing is saved; when the next person's sign-up already started, it is not stopped
- [x] Given a stop on its way after a 401, when the next person logs in, then their token is read only after the stop ended, and saved
- [x] Given stopping delivery fails after a 401, when the next person logs in, then their token is saved and only the error's name is logged
- [x] Given a refreshed session of the same person, when it arrives, then delivery is not stopped
- [x] Given a normal sign out, when the session ends after its before step, then delivery is not stopped a second time
- [x] Given a simulator or an app built before `expo-notifications`, when the session ends by itself, then nothing is stopped

## A yes after the session ended

- [x] Given the permission dialog is open, when the session ends and the person then says yes, then no token is read, nothing is saved and delivery stays stopped
- [x] Given a token read that outlives its 10 s cap, when the session ends, a yes comes and then that read ends, then delivery is stopped again
- [x] Given a yes after the session ended, when a person logs in, then their token is saved once

## Permissions

- [x] Given an owner or a tech, in business A or B, when their session ends by itself, then the same steps run with no role and no business id, and the phone is never asked for the permission

## Out of scope

- A session already gone when the app opens (it ended while the app was closed): the app only
  sees "signed out", and an offline start with an old token looks the same, so a stop there could
  silence a person whose session is fine. Needs its own row
- Removing the token on the server when a session ends: needs an API change
- Clearing pushes already shown on the phone
- Unit tests of the expo adapter, and a real-phone test: B326 (Edan)
