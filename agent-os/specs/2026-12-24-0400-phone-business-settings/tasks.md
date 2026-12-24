# Tasks: phone business settings (B476)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

Each line traces to the approved pictures, the parent spec, or the web's B474 rules.

- [x] 1. Spec, part 2 cut out (logo, editing a job type)
- [x] 2. Red: `shared/src/business-settings-rules.test.ts`
- [x] 3. Red: `business-settings/` tests for Me's rows and the page (`business.ts`), the save (`edit.ts`), each edit page and permissions; the changed tests listed in `shape.md`
- [x] 4. Green: shared rules
- [x] 5. Green: Me's rows and the page; delete `JobTypesLink`, `SettleUpDayLink`, `TeamLink` and their rules; Team's Back; Help's words
- [x] 6. Green: `EditPage`, then contact, address, time zone, reviews, share
- [x] 7. Routes `business/[businessId]/index` and `[part]`, both signed-in only in `_layout.tsx`
- [x] 8. `apps/mobile/AGENTS.md`: a short Business settings part (one key per read, refused as an answer, unsure saves)
- [x] 9. Look at the pages beside the pictures, also at large text
- [x] 10. Measure the bundle (merge `pre-develop` with B575 first); `pnpm verify` green; reviews; PR ready
