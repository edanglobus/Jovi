# Tasks: phone calendar in the new look (B506)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line (red): `day-list.test.ts`, `calendar-read.test.ts`, `calendar-screen.test.ts` (wiring, read from disk).
      With this spec go the tests of deleted parts: `block.test.ts`; in `calendar.test.ts` `todayViews`, `dayColumns`, the looks and the old
      states; in `slot.test.ts` the sheet and the tap (time in the business zone, no past start and the permission lines stay, as hours).
      `phone-shell.test.ts` "the calendar" row points at the new screen's own bottom room; `lanes` and `placeBlock` tests move to
      `packages/shared` if it doesn't have them yet
- [x] 3. `calendar-read.ts` and `day-list.ts` (green), then the hook
- [x] 4. `CalendarScreen` and its parts, with the business chips, `app/calendar.tsx` in the root layout, `CalendarButton` in `app/(tabs)/jobs.tsx`
- [x] 5. Delete the old grid, sheet, looks and words. Keep the four empty names while `today.tsx` on `pre-develop` imports them;
      once PR 876 is merged, merge `pre-develop` in and delete them
- [x] 6. Compare with both pictures, also at 320 wide and with large text; measure the bundle before and after; `apps/mobile/AGENTS.md`
- [ ] 7. `pnpm verify` green, reviews, retro

Not touched: `features/board`, `app/(tabs)/today.tsx` (PR 876), `packages/ui` (PR 873).
