# Tasks: scheduled sends move onto the work queue (B201)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation (shape, acceptance, standards); no route, so no contract
- [ ] 2. Red: pgTAP `supabase/tests/scheduled_sends_queue.sql`; replace the B127 sweep lines in
      `review_request_email.sql`; trigger list in `on_the_way_email.sql`; definer list in
      `business_isolation.sql`
- [ ] 3. Red: messaging handler tests (review request, stuck alert), wiring test, DB test
      (real close to email fake through the worker)
- [ ] 4. Green: migrations `20261219180000_notifications_one_stuck.sql`,
      `20261219180100_review_request_queue.sql`, `20261219180200_drop_review_requests_due.sql`,
      `20261219180300_stuck_job_alert.sql`
- [ ] 5. Green: queue kinds, handlers, repo, `messagingQueueHandlers`, `app.ts` wiring; drop the
      `ReviewRequestDue` listener
- [ ] 6. Refactor; docs: `supabase/AGENTS.md` cron and definer lines, `architecture.md` messaging
      row and review request line, ADR 0018 note (stuck alert on the queue)
- [ ] 7. `pnpm verify` green, retro done, PR ready
