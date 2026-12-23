# Tasks: an empty slot on the web Calendar starts New job (B536)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23. Choices the sources leave open
are under "Decided by autopilot" in `shape.md`.

- [x] 1. Spec
- [x] 2. Failing tests from `acceptance.md` (red): `calendar/slot.test.ts`, the Day and Week page tests,
      `new-job/form.test.ts`, a New job from a slot page test, the focus lines in a real browser if the test DOM can't show them
- [x] 3. `CalendarDay` slots and the `CalendarWeek` cell, with stories
- [x] 4. The opener, the shell and New job take a slot
- [x] 5. The calendar gives each column its slots
- [x] 6. Look at it in a real browser: a press beside a job, with the job panel open, 390 px
- [x] 7. Docs, first load budget, `pnpm verify` green, retro, PR ready
