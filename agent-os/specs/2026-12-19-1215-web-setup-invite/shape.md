# Shape: Web Setup step 3, invite the first technician (B290)

Source: backlog row B290 (B285 spec `2026-12-19-1130-web-setup-job-types`, Out of scope: "Step 3,
invite first technician"), product-spec F18 (owner setup) and F2 (tech invites), V0 acceptance
F2/F18, ADR 0020 point 7 (no invite SMS in V0: the owner sends the link). Design: web Setup /
Invite first technician / Step 3
(`design/web/new-business-setup-team-and-roles/setup-invite-first-technician-step-3.png`, Figma
`154:9513`: "Invite by phone. The tech gets an SMS link and lands on the mobile Invitation screen").

1. **Where**: a new bare page `/setup/invite` under the root (the design draws a lone card, like
   step 1, no sidebar), so `AuthGate` still guards it. Step 2's Continue, once all saved or when
   nothing changed, goes here instead of the web home
2. **Page** (thin, `apps/web/src/features/setup`): `AuthCard` with the logo in the card, title
   "Invite your first technician", subtitle "Step 3 of 3 · You get a link to send them by text
   or chat." Fields "Phone number", "Name", "Tech share" (placeholder "Business default", hint
   "You can change it per job"), button "Send invite", link button "Skip, I work alone".
   Business: the first in the token with `team.manage` (`firstBusinessWith`), the new owner's
3. **Send**: same checks and body as the Team page's invite (phone to E.164, name 1 to 80
   trimmed, share empty or a whole 0 to 100 with an optional `%`), then `createInvite`
   (`POST /v1/invites`). Lines show under each field at once, no call on a problem. One send at
   a time (`useOnce`)
4. **After 201**: the card shows the join link once (`inviteLink(token)`), "Copy link" and
   "Done"; Done goes to the web home (`/`). The token is never kept past the page (mutation
   `gcTime` 0, as on Team)
5. **Skip**: "Skip, I work alone" goes to `/` with no call
6. **Errors**: 409 `already_member` "This phone is already on your team"; 400 the check fields
   line; offline the connection line; any other (403, 404, 503) "The invite didn't go out. Try
   again." Fields keep what was typed. Same words as Team (`inviteErrorText`)
7. **Reuse, moved down a level** (never a sideways import of `features/team` internals): from
   `team/team.ts`, `InviteForm`, `EMPTY_INVITE`, `InviteBody`, `InviteErrors`, `checkInvite`,
   `canSendInvite`, `inviteErrorText`; from `team/api.ts`, `sendInvite`; and
   `team/components/InviteLink.tsx` move to `features/ui` (`invite.ts`, `InviteLink.tsx`),
   exported from `features/ui/index.ts`. Team imports them from `../../ui`; its words and tests
   stay the same. Text keys keep their names (`team.invite.*`, `team.link.*`)
8. **Steps and state**: `hooks/use-setup-invite.ts` (form, lines, send, sent link, copy, skip);
   the page only lays out. `SETUP_INVITE_PATH` exported from the setup door. Text through `t()`,
   styles from `tokens.css`, `authStyles` and `features/ui`
9. **Step words**: step 1 subtitle "Step 1 of 3 · ...", step 2 subtitle "Step 2 of 3 · ..."

## Decisions (small, reversible, autopilot)

- **No SMS (ADR 0020)**: the design says the tech "gets a text with a link to join Bright Home";
  in V0 the API sends nothing, so the page shows the join link to send, as the Team invite does.
  The subtitle says so and drops the business name (no extra read for one word)
- **No role chips**: `createInvite` makes technicians only (V1 roles); same call as the Team
  invite (spec `2026-12-15-2150-web-team-settings`, Out of scope). Not a new product question
- **Share hint** "You can change it per job" is true today (per job split, B65); an empty share
  follows the business default (`techPercent` left out)
- **No business with `team.manage`** in the token: the page goes to `/`, no call (display only;
  the API checks `team.manage` on the call)
- **Bare route, not shell**: matches the design card. Anyone with `team.manage` may open it again;
  it is a plain invite form
- **No API, contract or DB change.** `createInvite` and `inviteLink` exist (B36, B103)

## Routes

None new. Uses `POST /v1/invites` (`team.manage`).

## Out of scope

- Invite by SMS (B119, V1, ADR 0020); the tech landing on the phone's Invitation screen is the
  join flow (B36/B130), not this page
- Role chips Dispatcher and Owner (V1 roles)
- The business name in the subtitle
- Inviting more than one tech here (the Team page does that); resend or cancel of an invite
