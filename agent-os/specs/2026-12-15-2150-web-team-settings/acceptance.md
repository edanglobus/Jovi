# Acceptance: Web Team page (B103, W7, first slice)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec 8.6 (owner manages techs and percents; disabling keeps history), F18 and
section 6 (name, phone, percent; join only by invite, 7 days), ADR 0020 point 7 (no SMS: the
owner sends the link), v0-acceptance F18 (expired invite) and F4 (whole percents 0-100), the
approved designs `design/web/new-business-setup-team-and-roles/` (Team & roles, Invite person
modal, Step 3) and `design/web/settings/` (Team & settings), and the B08, B29, B110, B111, B114
specs. Logic lines are node tests of `team.ts`; page lines render `TeamPanel` or the page in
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

## Invite rows: new link and cancel

- [ ] Given a pending invite row, when the owner presses "New link", then `POST /v1/invites/{id}/resend` is sent once with the business id, and its 201 shows the new link the same way and asks the invites again
- [ ] Given a pending invite row, when the owner presses "Cancel invite" and confirms, then `POST /v1/invites/{id}/cancel` is sent once with the business id and the invites are asked again; pressing "Keep it" sends nothing
- [ ] Given a resend or cancel answers 409 `invite_used`, when it lands, then a banner reads that the person already joined, and members and invites are asked again; given 404, then the invites are asked again

## Member drawer: disable and turn back on

- [ ] Given an active tech row, when the owner clicks it, then a drawer opens with the name, phone, role, open jobs count, the Tech share field and "Disable"
- [ ] Given a member who manages the business, when the owner clicks the row, then no drawer opens
- [ ] Given Dani with 2 open jobs, when the owner presses Disable, then a dialog says Dani can no longer see or take this business's jobs, past jobs and money stay, and Dani still holds 2 open jobs; with 0 open jobs that last line does not show
- [ ] Given that dialog, when the owner confirms, then `POST /v1/members/disable` is sent once with the business id and Dani's user id, and the team is asked again so Dani reads Disabled
- [ ] Given a disabled tech's drawer, when it shows, then it has "Turn back on" and no share field, and pressing it sends `POST /v1/members/enable` once with the business id and user id, then the team is asked again
- [ ] Given disable or enable answers 409 `protected_member` or 404, when it lands, then the drawer shows a short reason and the team is asked again

## Member drawer: tech share

- [ ] Given a tech at 40%, when the drawer opens, then the share field reads "40"; given a tech who follows the default, then it is empty with "Business default (35%)"
- [ ] Given the owner types "45" and presses Save, when it is sent, then `POST /v1/members/percent` is sent once with the business id, the user id and `techPercent` 45, and the team is asked again
- [ ] Given the owner empties the field and presses Save, when it is sent, then `techPercent` is null
- [ ] Given "37.5", "-1" or "101", when the owner presses Save, then nothing is sent and the field reads "Use a whole number from 0 to 100"
- [ ] Given the share field, when it shows, then a line under it reads that the change counts for jobs closed from now on and closed jobs keep their split
- [ ] Given the save answers an error, when it lands, then the drawer shows a short reason and keeps the typed value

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
- **The final link format**: B38 settles it (an https link opens better in text apps); one
  function changes
