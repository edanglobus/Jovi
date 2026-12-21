# Tasks: phone Export to Excel for big exports (B302)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21
(Every line traces to product spec F12 (background export, short-lived signed link), 8 (files
kept 7 days, device-made ids) and F17 (in-app notification center), v0-acceptance F12 (the file
holds the filtered list) and F17 (every notification shows in the center), the B173 spec
(routes, errors, constants, states, Out of scope row 1), B303's decisions, and the approved
designs 251:9023 and 251:9098. Export again, the failed row and the period label need an API
change and wait on issue #551: Out of scope.)

- [x] 1. Save spec documentation
- [ ] 2. Red (`test-writer`): `history.test.ts` (choose, building words, queue errors), a
      `use-export` test (kept id, 403 fallback) (PQ1 to PQ11, PQ23); `inbox.test.ts` and an
      export-row test (PQ12 to PQ22, PQ24)
- [ ] 3. Green: history `history.ts`, `use-export.ts`, `BuildingSheet`, Month detail
- [ ] 4. Green: shell `downloadFile`; notifications export rows, `use-export-file.ts`, inbox tap;
      i18n
- [ ] 5. Refactor; docs: `apps/mobile/AGENTS.md` (history export line, shell `downloadFile`)
- [ ] 6. `pnpm verify` green, reviewers, retro, PR ready
