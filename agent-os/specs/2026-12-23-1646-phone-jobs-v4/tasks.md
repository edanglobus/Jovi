# Tasks: phone Jobs in the new look (B505)

Status: approved
Spec approved by: Edan (calendar-customers, 2026-12-23, derived by autopilot) on 2026-12-23

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line (red). `saved-sets.test.ts` "bookmark" lines and
      `who-takes-it/screens.test.ts` read the old screen: change them with this spec, keep what they check. The 3 handoff tests of
      `board/cancel.test.ts` move with `sheetHandoff` to `shell/sheet-handoff.test.ts`, same checks. Also moved to the new
      rows and list: the row and Clear lines of `search.test.ts`, `removed-person.test.ts`, the Jobs state card in
      `phone-shell.test.ts`
- [x] 3. `packages/shared/src/jobs-table.ts`; the web's `table.ts` uses it (green)
- [x] 4. `FilterChips` and `GroupCard` `count` in `packages/ui`: stories, visual pictures, `AGENTS.md`
- [x] 5. `features/search/jobs-tab.ts`, then `use-jobs-list.ts`, then the screen; `sheetHandoff` to `shell`
- [x] 6. Drop `SavedSetsButton`; Saved sets opens from the filter sheet
- [x] 7. Compare with `phone-jobs.png`, both pictures in the PR; `apps/mobile/AGENTS.md`; bundle limit
- [x] 8. `pnpm verify` green, reviews, retro

PRs 821 and 822 also change `packages/ui/src/index.ts`, `packages/ui/AGENTS.md` and `apps/mobile/src/i18n/en.ts`;
824 changes the web's `table.ts`. Add lines, keep both sides.
