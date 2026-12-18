# Tasks: Web calendar blocks show price and offered to N (B264)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; approved design) on 2026-12-18

Approval note: every line traces to the approved design `design/web/calendar-week-and-assign/`
(2026-12-14, Day blocks behind the Assign tech drawer), the B228 Out of scope, and the B23, B121
and B228 field and permission rules. Small UX gaps decided in `shape.md` "Defaults". No table
change; two additive answer fields.

- [x] 1. Spec: shape, acceptance, standards; `calendarJobPriceSchema` in the contract
- [x] 2. Red (`test-writer`): spread `calendarJobPriceSchema` into `calendarJobSchema`, fix typed
      fixtures, `pnpm contract`; `supabase/tests/calendar_price.sql` (C1 to C6, P3),
      `calendar.routes.test.ts` (C1, C5, P1, P2), `apps/web/src/features/calendar/calendar.test.ts`
      (`dayBlockLine`: D1 to D5), `calendar-page.dom.test.tsx` (D1, D6)
- [x] 3. Green, API: new migration `create or replace jobs.calendar` adding `quoted_price_cents`
      and `offered_to` (next free timestamp); `calendar.repo.ts` parse
- [x] 4. Green, web: `dayBlockLine` in `calendar.ts`, `DayGrid` passes it to `Block`, i18n key
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
