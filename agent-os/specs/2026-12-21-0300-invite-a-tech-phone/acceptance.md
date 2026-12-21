# Acceptance: Invite a tech from the phone, Invitation screen and Join sheet (B38)

Each line becomes one test with the same words. Source in brackets: B130 = `2026-12-15-0510-login-without-sms/acceptance.md` "Invite by share sheet and join"; D = approved design (`shape.md`).

## Invite link (shared)

- [ ] Given an invite token, when `inviteLink` builds the link, then it is `jovi://join#t=<token>` with the token URL-encoded after `#` and not in the path or query (B130)
- [ ] Given a link built by `inviteLink`, when `inviteTokenFrom` reads it, then it gives the same token; given any other URL, it gives null (B130)

## Preview (`POST /auth/invites/preview`)

- [ ] Given a live invite token, when the preview is asked, then the answer is the business name and the invited name, and no phone, percent, inviter or invite id (B130, #539)
- [ ] Given a used, expired, replaced, canceled or unknown token or a deleted business, when the preview is asked, then the answer is one 404 `invite_not_found` (B130)
- [ ] Given 30 preview calls from one IP in 15 minutes, when another comes, then the answer is 429 `rate_limited` (B130)
- [ ] Given a token shorter than 43 characters, when the preview is asked, then the answer is 400 `validation_failed`

## Join proof (`POST /v1/invites/join`, new migration)

- [ ] Given a signed-in person with no verified phone and a live token, when they join, then a technician membership with the invite's percent is added, with no phone match (B130 choice 1)
- [ ] Given a joined invite, when another person joins with the same token, then the answer is 409 `invite_expired` and no membership is added (B130)
- [ ] Given a joined invite, when the same person joins again while still a member, then the answer is the business and nothing changes (B130)
- [ ] Given a person with no contact phone, when they join, then the invite's phone becomes their contact phone; a person with a phone keeps theirs (B130)
- [ ] Given a person already an active member, when they join the same business again by a new invite, then no second membership is added (B130)
- [ ] Given the owner of business A, when they join business B by an invite, then they get a technician membership in B with the invite's percent, stay owner of A, and no second account is made (B130, #210)
- [ ] Given a signed-in caller with no `identity.users` row or a deleted one, when they join, then the answer is 404 `invite_not_found` and nothing is added (B130 shape)
- [ ] Given a join, when the audit log is read, then it has a join row with no email, phone or token (B130)

## Team list login email (`GET /v1/members`)

- [ ] Given an owner, when the team list shows a tech, then it has the tech's login email, and null for a person with no email login (B130 choice 1)

## Invite a tech screen (D `252:9095`, `252:9175`)

- [ ] Given an owner on the Me tab, when it shows, then it has an "Invite a tech" row; a tech (no `team.manage`) has none (D, shape choice)
- [ ] Given the Invite a tech screen, when it opens, then it shows Name, Mobile phone and Tech share with "Business default {n}%" from the business split, picked (D)
- [ ] Given Custom is picked, when the stepper is used, then the percent stays a whole number from 0 to 100 (D, product-spec F4)
- [ ] Given a name and a valid phone with Business default, when Share invite link is tapped, then `createInvite` is sent with no `techPercent`; with Custom 40, it is sent with `techPercent` 40 (D, B08)
- [ ] Given the invite is made, when the share sheet opens, then the message holds the business name and the `jovi://join#t=` link, and no phone, percent or tech name (B130)
- [ ] Given an empty name or a phone `toE164` refuses, when Share invite link is tapped, then nothing is sent and the field shows its error (D)
- [ ] Given the API answers 409 `already_member`, when the screen shows it, then the phone field says the person is already on the team and no share sheet opens (B08)

## Invitation screen and Join sheet (D `210:9005`, `102:2947`)

- [ ] Given a person not logged in opens an invite link, when the Invitation screen shows, then it names the business, has no inviter name or percent, and offers log in and create account (B130, #539)
- [ ] Given a person not logged in on the Invitation screen, when they log in or create an account, then the Join sheet opens for the same token (B130)
- [ ] Given a signed-in person opens an invite link, when the Join sheet shows, then it names the business, Role Tech, and "Already in" with their other businesses only when they have any; no inviter name or share (D, #539)
- [ ] Given the Join sheet, when Join this business is tapped and the API answers, then the session is refreshed and Today shows the new business (B130, contract)
- [ ] Given the Join sheet, when the person taps Not now, then no join is sent and the invite stays open (B130)
- [ ] Given a link whose preview or join answers 404 `invite_not_found` or 409 `invite_expired`, when the screen shows, then it says the link no longer works and to ask the owner for a new one (D error state)
- [ ] Given the phone is offline, when the Invitation screen opens, then it shows the offline state and nothing is joined (D offline state)
- [ ] Given an invite token, when the app keeps it during log in, then it is in memory only and never written to device storage or logs (B130 security)

## Permissions

- [ ] Given a tech, when they call `POST /v1/invites`, then the answer is 403 `permission_denied` (B130)
- [ ] Given business A's owner, when they read business B's team list, then no login email is returned (B130)
- [ ] Given a tech of a business, when they ask for its team list, then the answer is 403 `permission_denied` and no login email is returned (B130)
- [ ] Given the `anon` or `authenticated` role, when it calls `identity.preview_invite` or `identity.join_invite` directly, then it is refused (B130)

## Out of scope

- Inviter name and tech percent on the Invitation screen and Join sheet: issue #539 (Edan)
- Phone Team & roles list, pending invites, resend and cancel on the phone (no phone design)
- Showing the login email in the web or phone team UI (needs a design)
- Universal link domain, SMS invites (B119, V1), owner approval of joins, push when a tech joins
