# Acceptance: Web log in (B97)

Source: backlog row B97 (approved by Edan with ADR 0016), ADR 0016 ("Owners only; techs use
the phone app", "logic that would be copied goes down into `@jovi/shared`"), product-spec 8.6
(phone + SMS code, actions not roles, the app hides as convenience only), v0-acceptance
("Disabling a tech revokes all their sessions within one minute": a 401 signs the tab out), the
login spec `2026-12-13-0840-login` (B11 lines, same behavior on web), the approved design
`design/web/new-communication-and-system-web/auth-log-in-default.png`, B96 security note.

## Shared sign-in logic

- [ ] Given `@jovi/shared`, then it exports `createSessionStore`, `businessesFromToken`, `requestCode`, `typeCode`, `secondsUntilResend`, `resendText`, `formatUsPhone`, `welcomeWays`, `unconfiguredAuthClient` and the `AuthClient` type, and the phone app imports them from there (no second copy in `apps/mobile`)
- [ ] Given the phone app, when its tests, typecheck and visual tests run, then they pass with no screenshot change
- [ ] Given a token whose `businesses` claim gives `job.view_all` in any business, when `canUseOwnerWeb` reads it, then it is true
- [ ] Given a token with only tech actions, no business, or a claim that can't be read, when `canUseOwnerWeb` reads it, then it is false

## Log in page (phone code)

- [ ] Given no one signed in, when any web page opens, then the log in page shows with "Log in to Jovi", the subtitle and no sidebar
- [ ] Given `passwordLogin` is off, when the log in page shows, then only the phone code way is shown (no "Email or username" tab, no "Forgot password?")
- [ ] Given a valid US number, when the person asks for a code, then a 6-digit code is sent and the code step opens showing the formatted number
- [ ] Given a number that is not a valid US number, when the person asks for a code, then an inline error shows and no code is sent
- [ ] Given sending a code fails, when the person asks for one, then a retry message shows and the phone step stays open
- [ ] Given the code step, when the 6th digit is typed, then the web logs in without a button tap
- [ ] Given a wrong code, when it is sent, then the boxes show an error
- [ ] Given a code sent less than 30 s ago, when the person looks at resend, then it shows the time left
- [ ] Given no Supabase url or key in `/config.json`, when the person asks for a code, then it fails closed with the retry message

## Session

- [ ] Given a signed-in owner, when the session is saved, then it is written only to the tab's `sessionStorage`, never to `localStorage`
- [ ] Given a signed-in owner, when the page reloads in the same tab, then they are still signed in
- [ ] Given a signed-in owner, when `getApi()` calls a route, then it sends `authorization: Bearer <access token>`
- [ ] Given the API answers 401 for the current token, when `onUnauthorized` runs, then the session is cleared and the log in page shows
- [ ] Given the API answers 401 for an older token, when `onUnauthorized` runs, then the person stays signed in

## Owners only

- [ ] Given a signed-in person with `job.view_all` in a business, when the code is accepted, then they see the web home page, not the log in page
- [ ] Given a signed-in person without `job.view_all` in any business (a tech), when the web opens, then they see "use the phone app" and no owner page
- [ ] Given the "use the phone app" page, when the person taps "Log out", then the session is cleared and the log in page shows

## Text and styles

- [ ] Given the log in and "use the phone app" pages, then every word comes from `t()` and every color from a `tokens.css` variable

## Permissions

- The web hides owner pages from techs as a convenience only (product-spec 8.6, layer 1). The
  API still checks every action per business (no change here); a tech's token calling an owner
  route from the web still gets 403 from the API (covered by existing API tests)
- Business A vs B: no data is read in this slice

## Out of scope

- Password login, forgot password, the 5-tries lock: B37, B44
- "Stay logged in for 30 days": needs Edan (needs-edan issue)
- Start free trial, Privacy, Terms, Help links, session expired modal, business picker, sidebar
- Removing Expo web from mobile: B98
