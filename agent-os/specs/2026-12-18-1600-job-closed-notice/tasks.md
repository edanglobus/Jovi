# Tasks: Job closed notice, amount for money rights only (B218)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red: pgTAP `supabase/tests/job_closed_notice.sql`; `messaging.routes.test.ts` (new
      fields); `close-job.test.ts` (deliver after done close); `inbox.test.ts` (row words)
- [x] 3. Contract: `jobNumber`, `amountCents` on `listedNotificationSchema`; `pnpm contract`
- [x] 4. Green, database: migration with `notify_job_closed`, `closed_notice_seen_by_caller`,
      replaced `jobs.close_job` and `messaging.notifications_page`
- [x] 5. Green, API: repo parses the fields; `closeJob` takes `outbox`; wire in `jobs/index.ts`
- [x] 6. Green, app: `rowTitle` for `job_closed`, two i18n keys
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
