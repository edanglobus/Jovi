# Acceptance: Web Setup step 3, invite the first technician (B290)

Source: backlog row B290, product-spec F18 (owner setup, invite techs by a link, ~:291) and Flows
(owner setup with techs' name, phone and percent, ~:301), V0 acceptance F18, ADR 0020 point 7 (invite link sent by the owner, no SMS in V0),
design Setup / Invite first technician / Step 3 (154:9513), Team invite spec
`2026-12-15-2150-web-team-settings` (B103).

## From step 2

- [ ] Given setup step 2 with changed rows, when "Continue" saves them all, then `/setup/invite` shows, not the web home
- [ ] Given setup step 2 with nothing changed, when "Continue" is pressed, then `/setup/invite` shows and no write call is made
- [ ] Given setup step 1 and step 2, when they show, then their subtitles start "Step 1 of 3 ·" and "Step 2 of 3 ·"

## Page

- [ ] Given an owner on `/setup/invite`, when the page shows, then it has "Invite your first technician", "Step 3 of 3 · You get a link to send them by text or chat.", the fields "Phone number", "Name" and "Tech share" (placeholder "Business default", hint "You can change it per job"), "Send invite" and "Skip, I work alone", with no workspace sidebar
- [ ] Given a signed-in person whose token holds no business with `team.manage`, when `/setup/invite` opens, then the web home shows and no invite call is made

## Skip

- [ ] Given the invite page, when "Skip, I work alone" is pressed, then the web home shows and no API call is made

## Send

- [ ] Given phone "(347) 555-0112", name " Dani Levi " and share "35%", when "Send invite" is pressed, then `POST /v1/invites` gets the business id, phone "+13475550112", name "Dani Levi" and techPercent 35
- [ ] Given an empty share, when "Send invite" is pressed, then the body has no techPercent (business default)
- [ ] Given a bad phone, an empty name, or a share that is not a whole number from 0 to 100, when "Send invite" is pressed, then each field shows its line ("Check the phone number", "Add their name", "Use a whole number from 0 to 100") and no call is made
- [ ] Given a send is running, when "Send invite" is pressed again, then no second call is made

## After the invite

- [ ] Given `POST /v1/invites` answers 201 with a token, when it shows, then the card shows the join link made from that token, "Copy link" and "Done", and the form is gone
- [ ] Given the join link, when "Copy link" is pressed, then the link is copied and the button reads "Copied"
- [ ] Given the join link, when "Done" is pressed, then the web home shows

## Errors

- [ ] Given the API answers 409 `already_member`, when it shows, then "This phone is already on your team" shows and every typed value is kept
- [ ] Given the API answers 403, 404 or 503, when it shows, then "The invite didn't go out. Try again." shows, the page stays and every typed value is kept

## Team keeps working (shared bits moved down)

- [ ] Given the invite checks, link and send moved to `features/ui`, when the Team page invites, then its tests are moved, not weakened (cases moved to `features/ui/invite.test.ts`) and `features/setup` imports nothing from `features/team`

## Text and styles

- [ ] Given the step 3 page, then every word comes from `t()` and every color from a `tokens.css` variable

## Permissions

- `createInvite` needs `team.manage`, which the new owner holds (existing API tests: a tech gets
  403, a caller outside the business gets 404). The web picks the business and the redirect from
  the token for display only; the API checks the call
- Business A vs B: the page sends only the business id from the token; the invite is made in
  that business only (API rule)

## Out of scope

- Invite by SMS (B119, V1, ADR 0020): the design's "they get a text with a link to join Bright
  Home" becomes "You get a link to send them"; the owner sends it
- Role chips Dispatcher and Owner (API invites technicians only, V1 roles; as on the Team invite)
- The business name in the subtitle
- More than one invite here, resend or cancel (the Team page)
- Any API route, contract shape or DB change (only `INVITE_NAME_MAX` is exported from the contract); the phone's Invitation screen (join flow)
- Setup steps 2 and 3 take the first business with the action from the token, not the one just made
  in step 1 (owner of several businesses): backlog row B291
