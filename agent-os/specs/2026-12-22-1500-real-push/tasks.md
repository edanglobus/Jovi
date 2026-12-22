# Tasks: Real push with Expo (B73)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Traces: backlog B73 (Edan), product-spec F17 (iOS time-sensitive offers, Android channels), F2
(Expo Push), specs `2026-12-14-0900-notifications` and `2026-12-18-2232-offer-push-area`.
Autopilot decisions to confirm (needs-edan, not blocking): channel names and grouping, 10 phones
per person. Phone side, Expo receipts and offer buttons: Out of scope (new rows).

- [x] 1. Save spec documentation; contract `registerPushToken`, `removePushToken`, `pushTokenSchema`, `pushChannels`, `pushChannelOf`
- [ ] 2. Red: add both routes to `messagingRoutes`, `pnpm contract`; route tests, push adapter tests (fake `fetch`), config tests, pgTAP (table rules, functions, grants, account delete trigger)
- [x] 3. Migration `20261222150000_push_tokens.sql`: table, RLS, functions, trigger
- [x] 4. `EXPO_ACCESS_TOKEN` in `platform/config.ts` and `.env.example`
- [x] 5. `integrations/push`: `PushDevices` port, `expo.ts`, `words.ts`, `index.ts` picks it
- [x] 6. Messaging: `createPushDevices(db)`, routes mounted; `server.ts` wiring
- [x] 7. Standards: `rls.md` and `audit-and-delete.md` list `messaging.push_tokens`; no-caller functions list
- [ ] 8. `pnpm verify` green, reviews, retro, PR ready
