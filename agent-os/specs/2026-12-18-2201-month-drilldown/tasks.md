# Tasks: This month breakdowns open the filtered jobs list (B266)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Every acceptance line traces to the approved designs `212:10779` and `72:2594` ("click a bar to
open the filtered jobs"), product spec F9 and F10, and B192's breakdown rules. Small choices
(business time zone, done-in-month, no Not set link, URL shape) are in `shape.md` Decisions.

- [x] 1. Spec; contract first: new filters in `jobFiltersSchema`, `WEEKDAYS`/`DAY_HOURS` moved to `contract/jobs.ts`
- [x] 2. Red (`test-writer`): `contract/jobs.test.ts`; `job-search.routes.test.ts`, `job-search.repo.test.ts`, `export.routes.test.ts`; `supabase/tests/job_search_drilldown.sql`; `features/ui/jobs-drill.test.ts`; `features/insights/drill-links.test.ts`, `insights-breakdowns.dom.test.tsx`, `insights-page.dom.test.tsx`; `features/jobs/drill.test.ts`, `jobs-page.dom.test.tsx`; `router.test.ts`. `pnpm contract`, stage `apps/api/openapi.yaml`
- [x] 3. Migration `20261219090000_job_search_drilldown.sql` (replace `jobs.search_jobs`), `search-jobs.ts`, ports, `job-search.repo.ts`
- [x] 4. `features/ui/jobs-drill.ts` (`JobsDrill`, `jobsDrillHref`, `jobsDrillSearch`), exported from `features/ui`
- [x] 5. `features/insights/drill-links.ts`; cards and `Highlights` render `AppLink`s; words in `src/i18n/en.ts`
- [x] 6. `features/jobs/drill.ts` (body parts, chip words); `routes/jobs.tsx` `validateSearch`; `use-jobs.ts`, `FilterBar` chip
- [x] 7. Docs: `apps/web/AGENTS.md` (jobs and insights lines), job search SQL header comment
- [ ] 8. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
