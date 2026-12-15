# Tasks: Erase a customer's cancel reason (B161)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to ADR 0011 (cancel reason personal), product spec 8.6 (CCPA
erase) and the B59 spec, whose Out of scope names this row. No new product decision.

- [x] 1. Save spec documentation
- [ ] 2. Red (`test-writer`): `supabase/tests/customer_erase_cancel_reason.sql` from acceptance
- [ ] 3. Green: new migration `create or replace` `jobs.lock_closed_money` (erase exception) and
      `jobs.erase_customer_details` (clears `cancel_reason` under `jobs.erasing`)
- [ ] 4. `pnpm verify` green, reviewers (`db-reviewer`, `security-reviewer`), retro, PR ready
