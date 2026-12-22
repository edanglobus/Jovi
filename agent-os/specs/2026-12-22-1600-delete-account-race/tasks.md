# Tasks: Delete my account race (B356)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Approval note: every line traces to the review finding of #618 (B323 shape "Not locked", backlog
B356) and product-spec 8. No new product decision; the two Out of scope items are not product
questions.

- [x] 1. Spec: shape, acceptance, standards, references
- [ ] 2. Red: gate helper for the user row, `account-race.routes.db.test.ts` (forced order, two
      connections), grant checks
- [ ] 3. Green: migration `20261222160000_delete_account_race.sql` (`join_invite`,
      `create_business` read `identity.users` `for share`, join before the invite lock)
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
