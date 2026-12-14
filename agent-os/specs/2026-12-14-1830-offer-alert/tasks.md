# Tasks: Unanswered offer alert (B22)

Status: done
Spec approved by: Edan (V0 acceptance F2, derived by autopilot) on 2026-12-14; "X minutes" default is an open question in shape.md

- [x] 1. Save spec documentation
- [x] 2. Constant `OFFER_ALERT_MINUTES` in `@jovi/shared`
- [x] 3. pgTAP from acceptance (red), then migration: `permission_holder_ids`, unique index, `alert_unanswered_offers` (green)
- [x] 4. `Db.asSystem` (no caller), repo, use case `alertUnansweredOffers` with push, timer (tests first)
- [x] 5. Wire in `server.ts`, docs, `pnpm verify`, reviewers, retro, PR body
