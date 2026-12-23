# Acceptance: Push stops when the session is gone (B512)

Source: backlog B512 (reviews of #772), product-spec F17 and 8.6, spec
`2026-12-23-0036-push-stops-with-session`. Each line becomes one test. B73, B359, B388 and B495
lines stay true.

## Server: a token lives as long as its session (`push_tokens.sql`, `push-tokens.routes.test.ts`)

- [x] Given a token saved in a session, when that session's row is deleted or its `not_after` has passed, then the person's pushes no longer go to it; with a live session they do
- [x] Given a person with two phones, when one phone's session ends, then the other phone still gets pushes
- [x] Given a token whose session ended, when the person logs in again on that phone and saves it, then pushes go to it again
- [x] Given a token tied to a live session, when a late save by the same person comes from a session that is not live, then the live session stays and pushes still go to it; a save from another live session takes over
- [x] Given a token saved with no session (before this change, or by the API version still running), when a push is sent, then it goes only while the person has some live session (a tech turned off before this change gets none); the phone's next save adds the session
- [x] Given a save, when the API stores it, then the session is the verified access token's `session_id`, never one from the body; a missing or non-UUID claim is stored as none

## Phone: nobody is signed in at app open (`push-sign-up.test.ts`, `auth-only-client.test.ts`)

- [x] Given a saved session whose refresh Supabase refuses, when the app opens, then no session is saved on the phone and delivery is stopped once
- [x] Given a saved session and no network or a 5xx, when the app opens, then the session is still saved and delivery is not stopped; when a later refresh is refused, it is stopped then; when it works, it is not
- [x] Given no saved session (never logged in, or an earlier stop failed), when the app opens, then delivery is stopped once, the permission is never asked and no token is read
- [x] Given reading the saved session fails, when the app opens, then delivery is not stopped and only the error's name is logged
- [x] Given a person signed in during this app run, when they leave, then only the B495 and B388 steps stop delivery, never this one as well
- [x] Given a stop at app open on its way or failing, when a person logs in, then their token is read only after it ended, and saved
- [x] Given a simulator or an app built before `expo-notifications`, when the app opens with nobody signed in, then nothing is stopped

## Permissions

- [x] Given person B, when they call save or remove with a session or token of person A, then A's session never counts for B's token, and B's remove leaves A's token as it was
- [x] Given an owner or a tech, in business A or B, when their session ends, then the same rule holds: no role and no business is read
- [x] Given a signed-in person or a caller's claims, when they call `push_tokens_of` or write `push_tokens` directly, then it is refused as before

## Out of scope

- A route that removes a token with no session: not needed, see `shape.md`
- Deleting the rows of ended sessions: they get no push, and go as today (10 newest, `DeviceNotRegistered`, account delete)
- Clearing pushes already shown on the phone; a real-phone test: B326 (Edan)
