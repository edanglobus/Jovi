# Tasks: Saved sets picker on the phone Jobs tab (B199)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [x] 2. Tests (red): `search.ts` summary line, `picksOf` (set to picks, unknown tech, statuses, relative date), save body and button rule, 422 and other failure texts; `@jovi/ui` icon tests; `TabScreen` title row slot; sheet order and no-sets view
- [x] 3. `@jovi/ui`: `Icon` with `bookmark` and `chevron-forward`, `IconButton` uses it, stories (green)
- [x] 4. `features/shell`: `TabScreen` `titleAction` slot on the title row (green)
- [x] 5. `features/search`: `SavedSetsSheet`, hook for pick and save (reuse `["savedFilters", businessId]`), Jobs tab passes the bookmark; text in `i18n/en.ts` (green)
- [ ] 6. `pnpm verify` green, reviewers (`code-reviewer`, `spec-verifier`), retro, PR ready
