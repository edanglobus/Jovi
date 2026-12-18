# Acceptance: Sign-out warning with unsent changes (B243)

Source: Edan's answer on #247 and the approved design named in `shape.md`. The app has no
component test runner, so each line tests the feature logic the screen calls
(`features/shell/sign-out-warning.test.ts`, `features/tech-job/close-outbox.test.ts`,
`features/tech-job/photo-outbox.test.ts`).

## Warning

- [x] Given 2 status moves and 1 close waiting, when the person taps Sign out, then the warning says "3 changes not sent yet" and "2 status moves and 1 closed job are still on this phone. If you sign out now, they are dropped."
- [x] Given one close waiting, when the warning shows, then it says "1 change not sent yet" and "1 closed job is still on this phone. If you sign out now, it is dropped."
- [x] Given a move and 2 photos waiting, when the warning shows, then the body says "1 status move and 2 photos"
- [x] Given nothing waiting, when the person taps Sign out, then they are signed out with no warning
- [x] Given only refused ("not sent") rows, when the person taps Sign out, then no warning shows and those rows stay
- [x] Given a saved list not loaded yet, when the person taps Sign out, then the list is read first and its waiting changes are counted
- [x] Given the saved list cannot be read, when the person taps Sign out, then the list as last loaded is counted

## Choices

- [x] Given the warning, when the person taps "Stay signed in", then they stay signed in and every change still waits
- [x] Given the warning, when the person taps "Sign out and drop them", then the waiting changes and their kept photo files leave the phone, and then the person is signed out
- [x] Given dropping fails, when the person taps "Sign out and drop them", then they are still signed out

## Permissions

- [x] Given Ann's and Olive's saved lists on one phone, when Ann signs out and drops hers, then Olive's list stays

## Out of scope

- A shared `Dialog` in `@jovi/ui` (needs a Figma node, story and baseline): suggested row
- Keeping changes for the next sign in of the same person: Edan chose drop (#247)
- Sign out on the web (no offline queue there)
