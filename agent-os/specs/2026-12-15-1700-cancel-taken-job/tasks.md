# Tasks: Owner cancels a job a tech already took (B108)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to backlog B108, product spec F1, F17 and 8.6, v0-acceptance
(status order, no money moves on cancel, audit log), and the B66 and B72 specs. The one
behavior change to B66 (a job closed as customer canceled now answers the canceled job, not
illegal) is a retry rule, not a product decision: a taken job keeps its tech either way, so the
database can't tell the two cancels apart.

- [x] 1. Spec: shape (route, migration, API), acceptance, standards. Contract `cancelJob`
      summary and 409 text changed (409 only for done), `pnpm contract` run. The answer's
      `techNotified` is not in the contract yet: a required answer field fails typecheck until
      the route sends it, so `test-writer` adds it with the red contract test
- [ ] 2. Red (`test-writer`): pgTAP `supabase/tests/cancel_taken_job.sql`; update the B66 lines
      in `supabase/tests/cancel_job.sql` that this spec changes (taken job, closed as customer
      canceled); `cancel-job.test.ts` (outbox deliver), `job-cancel.routes.test.ts`, a db route
      test for the push; contract test for `techNotified`
- [ ] 3. Green, database: `supabase/migrations/20261215180000_cancel_taken_job.sql`
      (`jobs.cancel_job` replaced whole, `dispatch.cancel_offers`, drop `cancel_open_offers`)
- [ ] 4. Green, API: repo reads `tech_notified`, use case takes `outbox`, route 409 text, wiring
- [ ] 5. `pnpm verify` green, reviews (`db-reviewer`, `security-reviewer`), retro, PR ready
