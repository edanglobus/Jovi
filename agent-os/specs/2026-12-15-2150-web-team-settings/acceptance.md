# Acceptance: Web Team page (B103, W7, first slice)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec 8.6 (owner manages techs and percents; disabling keeps history), F18 and
section 6 (name, phone, percent; join only by invite, 7 days), ADR 0020 point 7 (no SMS: the
owner sends the link), v0-acceptance F18 (expired invite) and F4 (whole percents 0-100), the
approved designs `design/web/new-business-setup-team-and-roles/` (Team & roles, Invite person
modal, Step 3) and `design/web/settings/` (Team & settings), and the B08, B29, B110, B111, B114
specs. Member actions (drawer, turn off, turn back on, tech share) and invite row actions (new
link, cancel) have no approved frame: out of scope, issue #351. Logic lines are node tests of `team.ts`; page lines render `TeamPanel` or the page in
happy-dom with a fake `getApi`.

## List

- [ ] Given an owner of a business with `team.manage`, when the Team page opens, then members and invites of that business are each asked once
- [ ] Given an owner, two active techs, one disabled tech and two pending invites, when the page shows, then the rows are the members in API order, then the invites in API order, and the header reads "4 people · 2 invites pending"
- [ ] Given a member, when the row shows, then it reads the name with the phone as "(347) 555-0101" under it, the role name, Takes jobs "Yes" or "No", and the status pill Active or Disabled
- [ ] Given a member with no name, when the row shows, then the phone stands in the name's place
- [ ] Given a tech at 40%, when the row shows, then Tech share reads "40%"; given a tech who follows a 35% default, then it reads "35% · default"; given a member who manages the business, then it reads "—"
- [ ] Given a pending invite sent Dec 15, when the row shows, then it reads the name, phone, "Invited", its share and "Invite sent Dec 15"; given an expired invite, then the pill reads "Expired"
- [ ] Given the members or invites are loading, fail, or the browser is offline, when the page shows, then the loading, error with Try again, or offline state shows, and Try again asks both again
- [ ] Given a business with only the owner and no invite, when the page shows, then the owner's row shows and a line invites the owner to add their first tech

## Invite

- [ ] Given the owner presses "Invite a tech", when the dialog opens, then it shows Phone number, Name and Tech share (empty, "Business default"), and Send invite is off until phone and name are filled
- [ ] Given phone "(929) 555-0133", name "Carlos Ruiz" and share "40", when the owner sends, then `POST /v1/invites` is sent once with the business id, that phone, that name and `techPercent` 40
- [ ] Given the share is left empty, when the owner sends, then no `techPercent` is sent
- [ ] Given share "37.5", "-1" or "101", when the owner sends, then nothing is sent and the field reads "Use a whole number from 0 to 100"
- [ ] Given a phone that is not a phone number, when the owner sends, then nothing is sent and the phone field reads "Check the phone number"
- [ ] Given the invite answers 201 with a token, when it lands, then the dialog shows the join link `inviteLink(token)`, "Copy link", and says to send it to Carlos by text or chat, that it works for 7 days and only for that phone; the invites are asked again
- [ ] Given the link shows, when the owner presses Copy link, then the link is written to the clipboard and the button reads "Copied"
- [ ] Given the link dialog is closed, when the page shows, then the link is not shown anywhere again
- [ ] Given the invite answers 409 `already_member`, when it lands, then the dialog stays with its fields and reads "This phone is already on your team"; given 400 `validation_failed`, then it reads "Check the phone number and name"; given no answer, then it reads a network error and Send invite works again
- [ ] Given Send invite was pressed, when the answer has not come, then the button is off and a second press sends nothing

## Invite link

- [ ] Given a token, when `inviteLink` builds the link, then it is `jovi://join?token=<token>` with the token URL-encoded

## Permissions

- [ ] Given a person with no business that grants `team.manage`, when they open `/team`, then nothing is asked and the page reads that the owner manages the team
- [ ] Given the owner of A and a tech of B, when the Team page opens, then every call carries A's id and nothing of B is asked
- [ ] Given any team call answers 403 or 404, when it lands, then no member names or phones of an old answer stay on screen

## Out of scope

- **Settings on web** (business profile, default split, job types): follow-up row; the default
  split needs `defaultTechPercent` in the `getBusinessDetails` answer (no read route today)
- **Invite by SMS** (B119, V1, ADR 0020); the design's "They get a text" line is replaced
- **Role chips** Dispatcher and Owner in the invite, the "Dispatcher + tech" role, changing a
  role, and the Roles & permissions page: the API has technician invites only (V1 roles)
- **"Also works for <other business>"** (issue #231 default: show nothing)
- **Last active**, Jobs this month, Balance and Since columns (Team & settings design): no API
  gives them; Balance lives on Money
- **Technicians list and profile** (design 06: hourly pay, availability, service area, revenue
  tiles): no API, and Jovi pays by split, not by hour
- **Member drawer, turn off (disable) with its confirm, turn back on, and tech share edit**: the
  approved designs have no frame for them (no drawer, no confirm, no share field). The API is
  built (B29/B117, B111, B110); the screens wait for a Figma design (issue #351 point 1, Edan
  confirmed 2026-12-18)
- **"New link" and "Cancel invite" on invite rows**: the designs show no action on an invite row
  (B114 serves resend and cancel); they wait for the same design, issue #351 point 1
- **The final link format**: `jovi://join?token=<token>` for now (issue #351 point 2, Edan accepted
  the default 2026-12-18); B38
  settles it (an https link opens better in text apps); one function changes
