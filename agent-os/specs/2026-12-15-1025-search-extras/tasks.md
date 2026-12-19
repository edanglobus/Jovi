# Tasks: Search extras on the phone Jobs tab (B153)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract: `listSavedFilters`, `saveFilters`, `savedJobFiltersSchema`, `savedFilterSchema`, `savedDateRanges`, `MAX_SAVED_FILTERS` in `contract/jobs.ts`, exported from `@jovi/shared`. Defined, not yet in `jobRoutes`
- [x] 3. Tests (red): add both routes to `jobRoutes`, `pnpm contract`, commit `openapi.yaml`; route, use case and permission tests; DB test for `jobs.saved_filters` RLS and the 20 cap (`pnpm test:db`); `business_isolation.sql` lines; phone `.ts` tests (query bodies, date bounds with `weekStart`/`monthBounds`, chip labels, "Filters · N", save name, saved-set match, states)
- [x] 4. Migration `jobs.saved_filters` (table, unique name per person and business, RLS, definer list and save run as caller) with the `db-migration` skill (green)
- [x] 5. Jobs module: list and save use cases, repo, routes with `assertMember` (green)
- [x] 6. Phone: `features/search` (Jobs list, search box, chips row, filter sheet with Technician from `getCalendar`, Save as toggle, states), `app/(tabs)/jobs.tsx` renders it; text in `i18n/en.ts`; `StateCard` moved down to `@jovi/ui` if shared (green)
- [ ] 7. `pnpm verify` green, reviewers (`security-reviewer`, `db-reviewer`), retro, PR ready
