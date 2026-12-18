# Tasks: Offer alert sweep in pg_cron (B93)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/offer_alert_cron.sql` from the sweep, schedule and permission lines (red)
- [x] 3. Migration: `messaging.sweep_offer_alerts`, `messaging.sweep_job_reminders`, grants, two `cron.schedule` calls (green)
- [x] 4. Module tests for the `NotificationSaved` listener (red); listener in messaging, subscribed in `subscribeMessaging` (green)
- [x] 5. Remove `alerts.ts`, `reminders.ts`, their tests, `startTimers`, repo sweep methods, the sweep timer in `server.ts`; `OFFER_ALERT_MINUTES = 5`
- [x] 6. Docs: `supabase/AGENTS.md` timer and pg_cron lines, `architecture.md` if needed, B22 shape timer line
- [ ] 7. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
