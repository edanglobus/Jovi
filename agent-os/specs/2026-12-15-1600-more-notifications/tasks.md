# Tasks: Owner hears when a job is taken (B72)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Spec: shape (what is built, what is left), acceptance, standards. No route change
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/job_taken.sql`; `offers.test.ts` (deliver
      after accept); `dispatch.routes.db.test.ts` (push to the owner, push failure);
      the grant check (no role can run `notify_job_taken`)
- [x] 3. Green, database: `supabase/migrations/20261215170000_job_taken.sql` with
      `messaging.notify_job_taken` and the replaced `dispatch.accept_offer` (only adds the call)
- [x] 4. Green, API: `acceptOffer` takes `outbox`, delivers after `accepted`; wire in
      `apps/api/src/modules/dispatch/index.ts`
- [x] 5. Follow-up rows for the Out of scope lines (job closed with amount (after PR #275),
      cancel on my job, timer categories on the queue (B201)) and the needs-edan issue #294 are
      handled by the run's bookkeeping PR
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
