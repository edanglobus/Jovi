# Acceptance: GPS point on status moves (B87)

Source: `reference/v0-acceptance.md` F3 "Every change is recorded with time, user and location
(if allowed)", product spec F3 ("the GPS point of that moment. No continuous tracking in V0") and
Security ("location only while in use and only at status changes"), and the approved designs
`design/mobile/new-account-access-and-roles/` "Permissions / Location / Prompt" (asked on first
"On the way", not at install) and "Location / Denied" (the job still works). The app has no
component test runner (vitest, pure TS), so each line tests the feature logic the job screen
calls (`features/tech-job/status-point.test.ts`) with a fake phone location. Wiring only
(typecheck): the expo-location adapter, the job screen showing the two views.

## F3 Location if allowed

- [ ] Given location was never asked, when the person taps "On the way", then the explainer shows first and the phone's own dialog is not asked yet
- [ ] Given the explainer, when the person taps Continue and the phone allows, then the move is sent with the phone's point (lat, lng, accuracy in meters)
- [ ] Given the explainer, when the person taps Continue and the phone refuses, then the "Location is off" view shows and Continue without sends the move with no point
- [ ] Given the explainer, when the person taps Not now, then the move is sent with no point and the phone's dialog is never asked
- [ ] Given location is allowed, when the person taps "On the way" or "Arrived", then no explainer shows and the move is sent with the point of that moment
- [ ] Given location is refused, when the person taps "On the way", then the "Location is off" view shows; Continue without sends the move with no point and Open Settings opens the phone's settings and sends nothing
- [ ] Given location is refused or never asked, when the person taps "Arrived", then no view shows and the move is sent with no point
- [ ] Given location is allowed, when the phone gives no point in time (5 s) or fails, then the move is sent with no point and nothing shows an error
- [ ] Given a point outside the contract's ranges (lat, lng, accuracy), when the move is built, then it is sent with no point (or with no accuracy when only the accuracy is bad)
- [ ] Given a move sent with a point, when the API answers offline, illegal change or another error, then the screen does what it does today (nothing is saved on the phone, no point is kept)
- [ ] Given a phone with no location support, when the person moves a job, then no view shows and the move is sent with no point

## Permissions

- [ ] Given an owner doing a job on their phone, when they move it, then the same rules apply (the point follows the person's phone permission, not their role); the API still decides who may move
- [ ] Given any move, when it is sent, then the point goes only in that job's move body for its own business, and the phone never stores a point

## Out of scope

- Live tracking, arrival time for customers, "who is closest" for dispatch: not V0 (F3)
- Saving status moves offline with their point: B94 (the saved body will carry the point as built)
- Showing points to the owner (map, Activity): later item
- Location on the close (done, canceled): close sends no point today (contract `closeJob` has none)
- Explainer copy beyond what V0 does: needs-edan (see `shape.md`)
