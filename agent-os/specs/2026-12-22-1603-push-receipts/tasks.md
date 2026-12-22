# Tasks: Expo push receipts (B360)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Traces: backlog B360 (Edan's follow-up of B73), product-spec F2 (Expo Push) and F17, ADR 0018
(pg_cron plans, API calls out). No product decision taken; retry and owner alerts are Out of scope.

- [x] 1. Save spec documentation
- [x] 2. Red: Expo sender keep-ticket tests, receipts reader tests (fake `fetch`), handler tests, pgTAP (table rules, functions, grants, plan, cron, business isolation, account delete)
- [x] 3. Migration `20261222160300_push_receipts.sql`: table, RLS, functions, pg_cron job
- [x] 4. `integrations/push`: `keepTickets` on `PushDevices`, `PushReceipts` port, `expo-receipts.ts`, fake, `createPushReceipts`
- [x] 5. Messaging: queue kind, handler, repo, `createPushDevices.keepTickets`; `server.ts` wiring
- [x] 6. Standards: `rls.md` no-caller list and `audit-and-delete.md` signal-like list name the new table and functions
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
