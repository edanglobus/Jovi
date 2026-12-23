# Tasks: unpaid invoices in the job lists (B564, B373)

Status: approved
Spec approved by: Edan (V0 acceptance F16 and approved design v4 jobs table, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation
- [ ] 2. Red, API: the contract of `shape.md`, `pnpm contract`, typed test builders, contract tests, both lists' route tests on a real database, export, pgTAP (door, grants, index, plan, old arguments)
- [ ] 3. Migration: `invoices_one_unpaid` (own file)
- [ ] 4. Migration: `documents.unpaid_invoices`, `jobs.list_row`, `jobs.search_jobs`, `jobs.jobs_table`; signatures in `business_isolation.sql`
- [ ] 5. API: `filterValues`, ports, both repos, `searchJobsTable`
- [ ] 6. Red, web: `jobs.ts`, `table.ts`, page tests, Mark paid tests; `test/jobs-table.fake.ts` counts unpaid
- [ ] 7. Web: Unpaid view, strip, amount, empty words
- [ ] 8. Web: `useMarkPaid` and `MarkPaidCheck` in the invoices door, the row's button, the line over the table
- [ ] 9. Look at the built page at 1440, 900 and 390 px against the pictures (five views must fit or scroll in the toolbar)
- [ ] 10. Docs: `supabase/AGENTS.md`, `apps/web/AGENTS.md`, `architecture.md` (the door), glossary (Unpaid), permission matrix (Invoices row)
- [ ] 11. `pnpm verify` and `pnpm test:db` green, reviews, retro, PR ready
