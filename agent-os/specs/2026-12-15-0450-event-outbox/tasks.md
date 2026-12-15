# Tasks: Event outbox (B76)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/outbox.sql` from "Outbox table and functions" and "Permissions"; `business_isolation.sql` and `audit_log.sql` lines (red)
- [x] 3. Migration: `platform.outbox`, index, RLS, the four functions, grants (green)
- [x] 4. `platform/outbox.test.ts` from "Deliverer" (red); `platform/outbox.ts` `writeEvent`, `createOutboxDeliverer` (green)
- [x] 5. Dispatch: repo writes `OffersSent` in the send's transaction, `sendOffers` asks the deliverer to run after commit; HTTP and DB API tests (red, green)
- [x] 6. Messaging: `notifyOffers` throws when saving center rows fails; module tests (red, green)
- [x] 7. Wiring in `app.ts` and `server.ts` (timer every 10 s, stop on SIGTERM)
- [x] 8. Docs: `standards/database/audit-and-delete.md` names the outbox; `architecture.md` request flow if it changed
- [x] 8b. Review fixes: waiting-only marks, `event_failed` answers the state, claim index, 1 KB
      payload check, request delivers 5 rows, claim errors reported
- [ ] Follow-up (not this PR): pg_cron cleanup of old delivered rows (backlog row)
- [ ] 9. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
