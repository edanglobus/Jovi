# Tasks: phone Insights, one tech, first jobs (B461)

Status: approved
Spec approved by: Edan on 2026-12-22 (parent spec, slice derived by autopilot on 2026-12-24)

Parent: `../2026-12-22-2030-insights-v4`. "Our defaults" in `shape.md` are autopilot's choices.

- [x] 1. Spec, app size today (no contract change, no table)
- [ ] 2. Failing tests for every line (red); change only the old lines named in `acceptance.md`
- [ ] 3. Move the shared words and rules to `packages/shared/src/insights`; web and My month use them, their tests unchanged.
      Measure the app
- [ ] 4. Delete the old This month: screen, hook, tiles, words
- [ ] 5. Chart parts in `packages/ui`: props, `HeatGrid`, `OutlineChart`, stories, `AGENTS.md`. Measure the app
- [ ] 6. `insights.ts`, the hook, Insights with its states and first jobs, Look back's row
- [ ] 7. One tech and the four parts, their routes in `_layout.tsx`. Measure the app: at most 5,590,000
- [ ] 8. Compare with the four pictures at 393, and at 320 with text doubled; the web's Insights in Chromium; pictures in the PR
- [ ] 9. `apps/mobile/AGENTS.md`, `apps/web/AGENTS.md`; `pnpm verify` green, reviews, retro

If the PR gets too big, a safe cut is after task 6, with the tech and part rows not yet drawn as buttons.
