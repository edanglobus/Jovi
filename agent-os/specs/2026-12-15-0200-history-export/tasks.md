# Tasks: History list and Excel export of the filtered list (B27)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract: `exportJobs`, `EXPORT_MAX_JOBS`, `XLSX_MIME_TYPE` in `contract/analytics.ts`; `jobFiltersSchema`, `checkJobFilters` split out of the search schema in `contract/jobs.ts`. Defined, not yet in `analyticsRoutes`
- [x] 3. Tests (red): add `exportJobs` to `analyticsRoutes`, `pnpm contract`, commit `openapi.yaml`; use case, spreadsheet fake and adapter, route and permission tests; phone hooks (month bounds, filters, export) and screen states
- [x] 4. `spreadsheet` integration (port, ExcelJS adapter, fake); analytics `exportJobs` use case over jobs' `searchJobs`, audit, route; `app.ts` wiring (green)
- [x] 5. Phone: `features/history` (Month detail, filter sheet, export with `expo-file-system` and `expo-sharing`), route `app/history/[month].tsx`, Money tab link (green)
- [x] 6. `pnpm verify` green, reviewers (`security-reviewer`), retro, PR ready
