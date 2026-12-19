# Tasks: review request email after close (B127)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation (shape, acceptance, standards); no route, so no contract
- [x] 2. Red: pgTAP `supabase/tests/review_request_email.sql` (planned row, sweep window and
      limit, cron job, function answers, check, grants) and `business_isolation.sql` fixtures
- [x] 3. Red: messaging unit tests (review request listener, link, text and html, errors, logs)
      and a db test (repo read against a real close)
- [x] 4. Green: migration `20261219101000_review_request_email.sql` (Place ID column, table,
      jobs trigger, doors, sweep, `messaging.review_request_email`, cron job)
- [x] 5. Green: listener, review link, repo read, subscribe `ReviewRequestDue`
- [x] 6. Refactor; `supabase/AGENTS.md` definer list and architecture.md events line updated
- [x] 7. `pnpm verify` green, retro done, PR ready
