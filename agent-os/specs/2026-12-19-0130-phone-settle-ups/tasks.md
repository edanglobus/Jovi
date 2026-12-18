# Tasks: Settle-ups on the phone (B194)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19
(Period label = first move day to close day, the Settle-ups link on the Money tab, and the
missing "in cash" are autopilot decisions, asked in needs-edan; see shape.md.)

- [x] 1. Save spec documentation
- [x] 2. Contract: `listSettleUps`, `getSettleUp`, `settleUpSchema`, `settleUpJobSchema` in `contract/analytics.ts`, exported from `@jovi/shared`. Defined, not yet in `analyticsRoutes`
- [ ] 3. Tests (red): add both routes to `analyticsRoutes`, `pnpm contract`, commit `openapi.yaml`; SQL tests for `analytics.settle_ups` and `analytics.settle_up` (+ `business_isolation.sql` lines); use case, route and permission tests; phone helpers (`settle-ups.ts`), hooks and screen states
- [ ] 4. Migration (new, read only, no table change): `analytics.settle_ups`, `analytics.settle_up` (definer, caller checked live, jobs through the existing door)
- [ ] 5. Analytics module: `list-settle-ups.ts`, `get-settle-up.ts`, `settle-ups.repo.ts`, `settle-ups.routes.ts`, wiring in `analytics/index.ts` and `app.ts` (green)
- [ ] 6. Phone: move the export file writer and share device down to a shared place; feature `settle-ups` (link, list, one settle-up, export), routes `app/settle-ups/index.tsx` and `[settlementId].tsx`, `t()` keys `settleUps.*` (green)
- [ ] 7. Glossary: add "Settle-up" (UI word for a settlement)
- [ ] 8. `pnpm verify` green, reviewers (`security-reviewer`, `db-reviewer`), retro, PR ready
