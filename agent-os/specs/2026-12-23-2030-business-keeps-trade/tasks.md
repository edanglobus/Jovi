# Tasks: the business keeps its trade and "I work alone" (B537)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B537, Edan's approved parent spec `../2026-12-22-2340-setup-and-business-settings` (steps 1 and 4,
Ready) and the limits B472 wrote down. Small choices: `shape.md`, "Decided by autopilot".

- [x] 1. Save spec documentation; contract fields, `openapi.yaml`
- [ ] 2. Red: tests from `acceptance.md`; the tests named in `shape.md` ("Existing tests that change")
- [ ] 3. Green: the two migrations; pgTAP green
- [ ] 4. Green: identity saves and answers both; the saved trade picks the pack
- [ ] 5. Green: analytics answers `steps=needed`
- [ ] 6. Green: web step 4, Ready and its picture; `alone` leaves the address, `trade` leaves `kept.ts`
- [ ] 7. Green: `steps=needed` in the web's and the phone's read
- [ ] 8. `apps/web/AGENTS.md` (step 4, Ready), `supabase/AGENTS.md`; first load under the limit; `pnpm verify` green, reviews, retro, PR ready
