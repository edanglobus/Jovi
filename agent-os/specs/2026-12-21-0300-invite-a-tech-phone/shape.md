# Shape: Invite a tech from the phone, Invitation screen and Join sheet (B38)

Autopilot run 5e11954a. Builds task 4 of the B130 spec (`2026-12-15-0510-login-without-sms`,
"Invite by share sheet and join"; Edan OK'd its choice 1 on 2026-12-18, #210) on the phone,
with the approved designs:

- `design/mobile/new-close-photo-big-exports-invite-and-job-edits/` (approved 2026-12-21):
  `team-invite-a-tech-default.png` (`252:9095`), `team-invite-a-tech-share-sheet.png` (`252:9175`)
- `design/mobile/new-log-in-without-phone-code/log-in-invitation-no-phone-code.png` (`210:9005`):
  Invitation screen, not signed in
- `design/mobile/profile-and-contractors/...-join-another-business.png` (`102:2947`): Join sheet,
  signed in; states in `design/mobile/states-onboarding-and-login/` (Invitation loading, error,
  offline, long content)

**Issue #539 is open**: the Invitation screen and Join sheet show **no inviter name ("Avi added
you") and no percent ("Your share 35%")**, though the designs draw them. The `252:9175` README
note says the same.

## Why the API changes too

`identity.join_invite` still matches the caller's verified auth phone (B08). V0 accounts have no
verified phone (B132, ADR 0020), so today nobody can join. B130 choice 1: the one-time token is
the proof; the invite binds to the first account that uses it.

## Routes (contract first, ADR 0012)

| Method | Path                                | Access        | Change                                                                                  |
| ------ | ----------------------------------- | ------------- | --------------------------------------------------------------------------------------- |
| POST   | `/auth/invites/preview`             | public        | **New** `previewInvite`: `{ token }` -> 200 `{ invite: { businessName, invitedName } }` |
| POST   | `/v1/invites/join`                  | signed_in     | Same contract; the migration drops the phone match                                      |
| GET    | `/v1/members`                       | `team.manage` | `teamMemberSchema` gains `loginEmail: string \| null` (B130 choice 1)                   |
| POST   | `/v1/invites`                       | `team.manage` | unchanged (the phone calls it as the web does)                                          |
| GET    | `/v1/businesses/{businessId}/split` | `team.manage` | unchanged ("Business default 35%")                                                      |

`previewInvite` is in `packages/shared/src/contract/identity.ts` and exported, **not yet in
`identityRoutes`** (the drift test refuses an unserved route). `test-writer` adds it there, adds
`loginEmail` to `teamMemberSchema`, runs `pnpm contract` and stages `apps/api/openapi.yaml`.

- `previewInvite` errors: 400 `validation_failed` (token length), 404 `invite_not_found` (unknown,
  used, expired, replaced, canceled, business deleted: one answer), 429 `rate_limited` (30 per IP
  per 15 minutes, B52 numbers, `platform/rate-limit.ts` keyed by `clientIp`). Never the phone,
  percent, inviter or invite id. Token in the body so it is never in request logs

## Database (one new migration, never edit an old one)

- `identity.join_invite(token_hash)` replaced: no verified-phone match. Needs a caller with a
  live `identity.users` row (made at sign up, B132); none or deleted -> `not_found`. Live token ->
  technician membership with the invite's percent, `used_by = caller`. A person whose `phone` is
  null takes the invite's phone (contact only). Keeps the B305 membership lock, the "disabled
  member comes back as technician" rule and the retry rule (same person, still a member, answers
  the business). Another person with a used token: `expired` (409)
- New definer `identity.preview_invite(token_hash)` -> `{ business_name, invited_name }` for a live
  invite only, else null. `execute` to `jovi_api` only (not `anon`, `authenticated`)
- The team list read returns the login email from `identity.user_logins` for `team.manage`
  callers of that business only
- Tables: `identity.invites`, `identity.memberships`, `identity.users` (phone), `identity.user_logins`
  (read). No new table

## Invite link (shared, one format for web and phone)

- `inviteLink(token)` in `@jovi/shared` becomes `jovi://join#t=<token>` (token URL-encoded, after
  `#`, never in path or query: B130 acceptance). Settles issue #351 point 2 for V0. The web invite
  dialog and setup step use the same helper, so they change with it
- New `inviteTokenFrom(url)` next to it: the token of a `jovi://join#t=...` link, or null. The
  phone reads the opening URL with `expo-linking` (`Linking.useURL`), not router params, because
  the token is in the `#` part

## Phone app

New feature folder `apps/mobile/src/features/team` (door `index.ts`); screens thin, logic in `.ts`.

**Invite a tech** (`252:9095`), route `app/team/invite/[businessId].tsx` (like `job-types/[businessId]`):

- "Team · {business}", title "Invite a tech", Cancel. Name, Mobile phone (`toE164`, like the web
  `checkInvite`), Tech share: "Business default {n}%" (from `getBusinessSplit`) or "Custom for
  {first name}" with a stepper, whole percents 0 to 100. Note: "The link works once, for 7 days.
  The message has the business name and the link only."
- Share invite link: `createInvite` (no `techPercent` for Business default), then the system share
  sheet (`Share.share`): message "{business} invited you to Jovi: {link}", sheet title "Join
  {business}" (`252:9175`). The token lives only in memory for that share
- 409 `already_member` and 400 show under their field; network errors as a Notice. A dismissed
  share sheet keeps the invite (the web team page can resend it, B114)
- Reuse: the Tech share card is B299's `ShareChoices` (`@jovi/ui`, PR #560). Build waits for #560
  to merge (or merges `pre-develop` in); never a second copy

**Entry**: the owner Me design (`new-account-access-and-roles/account-me-owner.png`) has a "Team &
roles" row, but the phone Team & roles list has no design. Small reversible choice: an "Invite a
tech" row on the Me tab, only when the session's business holds `team.manage` (display only; the
API checks), in its own card like `JobTypesLink` (#560). It moves into Team & roles when that
design comes

**Invitation screen** (`210:9005`), route `app/join.tsx`, opened by the link:

- Reads the token, calls `previewInvite`. Live: "You're invited", "Join {business}", initials
  tile, card title "You're invited as a tech" (no inviter, #539), the two benefit lines. Not
  signed in: "Join with my account" -> Log in; "New to Jovi? Create an account" -> Create account;
  after sign in the app opens the Join sheet with the same token. Signed in: the Join sheet
- States from the designs: loading; 404 -> "This invite link no longer works. Ask the owner for a
  new one."; offline; long business names wrap
- The token stays in memory only (a `features/team` store) during sign up or log in; never in
  device storage or logs. A killed app means tapping the link again

**Join sheet** (`102:2947`): "New invite", "Join {business}?", "You keep your other businesses, and
all your jobs stay in one list." Rows: Role "Tech"; "Already in" with the person's other business
names, only when they have one. No inviter, no "Your share" (#539). Join this business ->
`joinInvite`, refresh the session (contract), then Today. Not now -> closes, nothing sent, invite
stays open. 409 `invite_expired` and 404 -> the "no longer works" text; 429 -> "Too many tries.
Try again in a few minutes."

## Small choices made (reversible)

Link `jovi://join#t=` (no domain yet); Me row "Invite a tech" until a Team & roles phone design;
card title "You're invited as a tech" for "Avi added you as a tech"; token in memory only; share
text "{business} invited you to Jovi: {link}".

## Out of scope

- Inviter name and tech percent on the Invitation screen and Join sheet (issue #539, Edan)
- Phone Team & roles list, pending invites, resend and cancel on the phone (no phone design; the
  web has them, B114)
- Showing `loginEmail` in the web or phone team UI (needs a design; the API field comes here)
- Universal link domain (`https://`), SMS invites (B119, V1), owner approval of joins, push when a
  tech joins
