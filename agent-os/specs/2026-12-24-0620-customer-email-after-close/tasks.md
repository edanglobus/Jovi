# Tasks: A tech fills an empty customer email, never changes one (B496)

Status: approved
Spec approved by: Edan (backlog row, derived by autopilot) on 2026-12-24

Traces: backlog row B496; `2026-12-23-0008-contact-ends-at-close` ("Known, not closed here");
`product-spec.md` F6 and 8.6.

- [x] 1. Spec
- [ ] 2. Red (`test-writer`): `supabase/tests/customer_email.sql` and `job-close.routes.db.test.ts`. Lines marked
      "as today", and others an existing test proves, reuse that test. `edit_customer.sql`, `undo_own_job.sql`,
      `receipt_email.sql` and `contact_ends_at_close.sql` save as a tech too: they must stay green unchanged
- [ ] 3. Green: migration `20261224140000_tech_fills_email.sql` (check that it is still the last one), the
      `closeJob` description and `pnpm contract`
- [ ] 4. `supabase/AGENTS.md` line; in the B433 spec, "Known, not closed here" points to this one
- [ ] 5. `pnpm verify` and `test:db` green, `db-reviewer` and `security-reviewer`, retro, PR ready
