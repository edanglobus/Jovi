# Tasks: Settle-up day (B195)

Status: approved
Spec approved by: Edan (issue #286 answer and design approved 2026-12-21, derived by autopilot) on 2026-12-21

- [x] 1. Save spec documentation; contract input `settleUpWeekday`, `settleUpDaySchema`, `DEFAULT_SETTLE_UP_WEEKDAY`
- [x] 2. Red: answer fields `settleUp` on business details and History months (contract), API, pgTAP, phone and web tests from `acceptance.md`; `pnpm contract`
- [x] 3. Migration: `settle_up_weekday` column, audit row, `update_business`, `business_details_json`, `history_months`
- [x] 4. `nextSettleUpOn` in `@jovi/shared`; identity and analytics answers
- [x] 5. Phone: Settle-up day row and sheet (business-settings), History info card
- [x] 6. Web: Settle-up day card in the Business details drawer
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
