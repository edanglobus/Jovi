# Tasks: unpaid invoices in the job lists (B564, B373)

Status: approved
Spec approved by: Edan (V0 acceptance F16 and approved design v4 jobs table, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation
- [x] 2. Red, API: the contract of `shape.md`, `pnpm contract`, typed test builders, contract tests, both lists' route tests on a real database, export, pgTAP (door, grants, index, plan, old arguments)
- [x] 3. Migration: `invoices_one_unpaid` (own file)
- [x] 4. Migration: `documents.unpaid_invoices`, `jobs.list_row`, `jobs.search_jobs`, `jobs.jobs_table`; signatures in `business_isolation.sql`
- [x] 5. API: `filterValues`, ports, both repos, `searchJobsTable`
- [x] 6. Red, web: `jobs.ts`, `table.ts`, page tests, Mark paid tests; `test/jobs-table.fake.ts` counts unpaid
- [x] 7. Web: Unpaid view, strip, amount, empty words
- [x] 8. Web: `useMarkPaid` and `MarkPaidCheck` in the invoices door, the row's button, the line over the table
- [x] 9. Look at the built page at 1440, 900 and 390 px against the pictures (five views must fit or scroll in the toolbar)
- [x] 10. Docs: `supabase/AGENTS.md`, `apps/web/AGENTS.md`, `architecture.md` (the door), glossary (Unpaid), permission matrix (Invoices row)
- [x] 11. `pnpm verify` and `pnpm test:db` green
- [x] 12. Reviews, retro, PR ready
