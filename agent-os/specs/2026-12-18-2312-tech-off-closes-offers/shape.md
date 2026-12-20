# Shape: Turning a tech off closes their waiting offers (B261)

## Source

- Backlog B261 (from PR #377, B256 Out of scope "Open offers to the tech")
- B256 (`../2026-12-18-2100-tech-off-unassign/`): turning off sends accepted jobs back to
  Unassigned, the tech's accepted offer reads `taken`, nobody is told
- v0-acceptance F2: "A disabled tech gets no offers and cannot accept"; Security: disabling blocks
  that business at once
- B257 (`../2026-12-18-2115-offer-canceled-switch/`): `offer_canceled` follows `job_changed`

## Scope

When the owner turns a tech off, every offer to that tech in that business that is still waiting
for an answer (`answer is null`) closes as `taken`. Today those rows stay open: a re-enabled tech
could accept an offer the owner thinks is gone. The job itself does not change (an `offered` job
stays `offered`, like after a decline; the B22 "job not taken" alert still runs). Other techs'
offers and other businesses' offers stay open.

## Database (one new migration `20261219060000_tech_off_closes_offers.sql`, no table change)

- New door `dispatch.close_open_offers(business uuid, tech uuid) returns integer`, granted to no
  one: `answer = 'taken', answered_at = now()` on the tech's open offers in that business.
  Answers how many closed
- `identity.disable_member` replaced (copy of `20261218210000`, whole): on every `disabled`
  answer, after the memberships lock, calls `close_open_offers` first, then
  `unassign_not_started`. Close first: an accept running at the same moment holds the offer row;
  the close waits, skips the now accepted offer, and the next statement's unassign sees the
  accepted job and sends it back. Refused answers change no offer
- No notification, no outbox row, no board signal: the owner's drawer already lists only offers
  of techs who may accept (B255)

## Decisions (autopilot, match B256, small and reversible)

- **Answer `taken`**, not `canceled`: same word B256 gives the tech's accepted offer, and
  `dispatch.send_offers` reopens only `taken` offers, so after a re-enable the owner can offer
  the job to the tech again. `canceled` stays "the job was canceled"
- **Nobody is told**: the tech is off (B256 rule), so no `offer_canceled` (which would follow
  `job_changed`, B257) and no owner notice

## Out of scope

- The turn off confirm on web listing waiting offers (the B245 design shows jobs only)
- Moving an `offered` job with no open offer left back to `new` (a decline doesn't either)
- Offers left open by techs turned off before this change: a second turn off closes them

## Touches

- Folders: `supabase/migrations`, `supabase/tests` (`tech_off_closes_offers.sql`),
  `supabase/AGENTS.md`, B256 spec Out of scope note
- Tables written: `dispatch.job_offers` (through the door). API, contract, app, web: none
