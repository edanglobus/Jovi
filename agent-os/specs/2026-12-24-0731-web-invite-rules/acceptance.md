# Acceptance: the web's invite rules come from `@jovi/shared` (B554)

Each line becomes one test with the same words. "Pin" is green before and after; "Red" fails until the copy is gone.

## Pins (behavior stays)

- [ ] Given a resend fails with `already_member`, `rate_limited` or `validation_failed`, then `resendEndText` is null; with `forbidden`, `permission_denied` or `no_business`, "The owner manages the team"; with `invite_used`, "Luis already joined."; with `not_found`, "This invite is no longer there."; with any other code, the line that sends to the waiting list
- [ ] Given a cancel fails, then only `invite_used` and `not_found` say that the invite is gone
- [ ] Given an invite made this minute, also by a clock that is a minute behind, then its row reads "7 days left", never 8; given less than a day left, "1 day left"
- [ ] Given the API says expired, or the clock is at the end of the link, then the row reads "Email, expired" with no days; one second before the end it is not expired

## Red (one rule for both apps)

- [ ] Given the shared `inviteDaysLeft` and `isInviteExpired` answer something else, then the waiting rows show that answer
- [ ] Given the shared `isInviteExpired` answers something else, then setup's ready page and the line of an open waiting invite follow it
- [ ] Given the shared `resendEnd` answers something else for a code, then `resendEndText`, `inviteGoneText` and `isRefused` follow it
- [ ] Given the shared `checkInviteContact` refuses a contact, then `checkInvite` shows that field's line and sends nothing
- [ ] Given the shared `inviteWays` and `inviteAppUrl` answer something else, then the ready step shows those ways in that order, with that address

## Permissions

No change: the lines of `2026-12-23-0045-web-invite-form-panel` (403, 404, business A and B) stay green as they are.

## Out of scope

- An invite's days in the business time zone on the web: it changes a shown date and needs one more read
- Any word, look or step of the invite form; the phone; `packages/shared`
- Settings, and the business settings rules (PR 881)
