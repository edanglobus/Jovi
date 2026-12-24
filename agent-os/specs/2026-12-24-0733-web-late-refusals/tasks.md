# Tasks: late web refusals (B587, B598 web part, B516)

Status: approved
Spec approved by: Edan (approved specs named in `shape.md`, derived by autopilot) on 2026-12-24
Choices those leave open, the new words too, are autopilot's, under "Decisions" in `shape.md`.

- [x] 1. Spec
- [x] 2. Failing tests from `acceptance.md` (red). Lines that hold today are guards: say so in the test
- [x] 3. Words: `lateCancel` in `cancel.ts`, `lateResend` in `offers.ts`, the new keys in `en.ts`
- [x] 4. `useCancel` and `useResend` on `useLateSaves`; an answer acts only on its own opening
- [x] 5. `use-job-panel.ts` (`late`, and the job in place of its id), `PanelBanners`, the comment of `LateAssigns`
- [x] 6. `forgetThen` around `onSearch` and `onDropDrill`
- [x] 7. The three slow tests split, timed before and after the same way, times in `shape.md`
- [x] 8. Look at it in a real browser: the line on the page (both) and in the panel (cancel), 1440 and 390 px
- [x] 9. `apps/web/AGENTS.md` (late cancels and Resends), `pnpm verify`, retro. The PR stays a draft until its reviews ran
