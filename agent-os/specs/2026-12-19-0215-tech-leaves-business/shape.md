# Shape: Tech leaves a business (B116)

## Source

- Backlog B116 (roles review, F18): own membership ends, open jobs go back to Unassigned,
  balance stays for settlement, the last `business.manage` holder cannot leave, no key
- `reference/product-spec.md` 8.6 and its data model (`memberships`: a tech can serve many),
  `reference/v0-acceptance.md` Security (sessions end only if no other active business, issue
  52 / B117; a tech in two businesses keeps each business apart)
- Edan's decisions: B256 (turning a tech off sends accepted, not started jobs to Unassigned,
  started jobs stay, the tech is not told), B261 (their waiting offers close as `taken`),
  #333 / B234 (the owner may take back at any status), one login can hold many roles across
  businesses
- Code paths reused: `dispatch.close_open_offers` (B261), `dispatch.unassign_not_started`
  (B256, through `jobs.take_back`), the B117 session rule of `identity.disable_member`

## Scope

A signed in person ends their own membership in one business. The business closes to them at
once (live RLS), their offers still waiting close, their accepted jobs go back to Unassigned,
and their ledger lines and balance stay so the owner can still settle them. Their sessions end
only when no other active business is left (B117). The last person who can manage the business
(`business.manage`) is refused, so a business is never left with no one to run it.

## Route (contract first)

`POST /v1/members/leave`, id `leaveBusiness`, tag `identity`, access `"signed_in"` plus
`assertMember(caller, businessId)` (the caller's own membership, no key: the http-contract
"own records" case). The definer function checks the caller live.

- Body: `{ businessId: uuid }`
- Answer 200: `{ member: { businessId, userId, active: false } }` (`memberSchema`)
- 404 `not_found`: the caller is not an active member of the business
- 409 `last_manager`: the caller can manage the business and no other active member can
- Sending it again while the token still lists the business answers the same

## Database (one migration `20261219102000_tech_leaves_business.sql`)

- Door `identity.end_sessions_if_no_business(person uuid)`, granted to no one: the B117 block
  moved out of `identity.disable_member` (delete the person's `auth.sessions` and
  `auth.refresh_tokens` when no active membership in a live business with a live role is
  left). `identity.disable_member` is replaced (whole copy of `20261219060000`) to call it,
  with no change of behavior; the B29, B117, B256 and B261 tests guard it
- `identity.leave_business(business uuid) returns jsonb`, security definer, `search_path = ''`,
  granted only to `jovi_api`. The person is `auth.uid()`. Answers `{outcome, member}`:
  `left | last_manager | not_found`; only `left` names the member
  1. Advisory xact lock on the business id (two co-managers leaving at once can't both pass the
     last manager check), then all the caller's memberships in id order (as `disable_member`)
  2. No live membership: one of the caller's in that business that ended earlier answers `left`
     again and changes nothing; else `not_found`. A turned off membership is `not_found`: the
     owner already closed the business to them
  3. The caller's role holds `business.manage` and no other active, live member's role in a live
     state does: `last_manager`, nothing changes
  4. Else the membership ends: `active = false, deleted_at = now()` (the existing audit trigger
     records it). Open invites for their phone in that business stop working (as disable)
  5. `dispatch.close_open_offers`, then `dispatch.unassign_not_started` (the B261 order), then
     `identity.end_sessions_if_no_business`
- No new table or column. Ledger, settlements and balances read by `tech_id` and
  `identity.member_name` (any membership row), so the left person's balance stays listed

## Decisions (autopilot, match B256, B261 and B117; small and reversible)

- **Membership ends = soft deleted** (`deleted_at` plus `active = false`), not only turned off:
  the owner's turn on (B111) and the team list (B114) see live memberships only, so the owner
  can't pull the person back without a new invite; `join_invite` then makes a new membership.
  Nothing is lost: the row and its audit rows stay
- **Started jobs stay**: as B256, `on_the_way` and `arrived` jobs stay with the person; the owner
  takes them back by hand (#333 / B234). Only `accepted` jobs go back
- **History of a job sent back** reads accepted to new by the person who left (the status trigger
  records the caller, as B256 records the owner)
- **Nobody is told**: as B256 and B261, no notification, no push, no outbox row; the owner board
  updates through the `jobs.board_changes` signal
- **Sessions**: the B117 rule. The access token already held stays valid until it expires (up to
  1 hour), but live RLS refuses the business at once

## Touches

- Folders: `packages/shared/src/contract` (identity), `apps/api/openapi.yaml`,
  `apps/api/src/modules/identity` (application, adapters/db, adapters/http),
  `supabase/migrations` (new `20261219102000`), `supabase/tests` (`tech_leaves_business.sql`),
  `supabase/AGENTS.md`, `agent-os/product/glossary.md`
- Tables written: `identity.memberships`, `identity.invites`, `auth.sessions`,
  `auth.refresh_tokens`; through the doors `jobs.jobs`, `dispatch.job_offers`
- App and web: none (no approved "Leave business" design in `design/`)
