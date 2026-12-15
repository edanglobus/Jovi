# Tasks: Erase GPS points of job events on a deletion request (B64)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to ADR 0011 (event point personal, erasable), product spec 8.6
(CCPA erase, soft delete with restore) and the B59, B161 and B14 specs, whose Out of scope names
this row. A person's deletion request and the job purge need new product decisions: Out of scope,
asked of Edan.

- [x] 1. Save spec documentation
- [x] 2. Red (`test-writer`): `supabase/tests/customer_erase_gps.sql` from acceptance
- [x] 3. Green: new migration (timestamp >= `20261215071000`) `create or replace`
      `jobs.erase_customer_details` from `20261215063000_erase_cancel_reason.sql`, adding the
      `job_events` point clear; re-run the revoke
- [ ] 4. `pnpm verify` green, reviewers (`db-reviewer`, `security-reviewer`), retro, PR ready
