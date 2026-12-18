# Tasks: Owner cancel tells techs with an open offer (B219)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to Edan's answer on #294, B108's Out of scope and product spec
F17 (quiet hours, center). The own category is a small, reversible naming call (see shape.md).

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red: pgTAP `supabase/tests/cancel_tells_offered.sql`, B108's new-or-offered line in
      `cancel_taken_job.sql` (now counts `job_changed` only), `cancel-job.test.ts`,
      `job-cancel.routes.db.test.ts`, `messaging.test.ts`, `inbox.test.ts`
- [x] 3. Contract: `offer_canceled` in `notificationAudience`, `cancelJob` summary, `pnpm contract`
- [x] 4. Green, database: migration with `is_category`, `notify_offer_canceled`, `jobs.cancel_job`
- [x] 5. Green, API: repo parses `offers_notified`, use case delivers
- [x] 6. Green, app: i18n words, tap opens the offer screen
- [x] 7. `pnpm verify` green, reviews, retro, PR ready
