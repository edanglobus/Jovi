# Tasks: customers by who was served last, notes in their history (B580, B600)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

Traces: `product-spec.md` F8 ("past jobs, amounts, notes"); `v0-acceptance.md` F8, F10 (under one second over 10,000 jobs, a
tech's search); `design/v4/calendar-customers` (approved 2026-12-23, "who was served lately"); backlog B580, B600.

- [x] 1. Spec, contract: `order` of `searchCustomers`, `jobSearchRowSchema`
- [ ] 2. Red (`test-writer`): `supabase/tests/customer_history.sql`, `job_search.sql`, `hot_query_plans.sql`,
      `customers.routes.test.ts`, `customers.routes.db.test.ts`, `job-search.routes.db.test.ts`, the phone's `customers*.test.ts`
- [ ] 3. Green, API: migrations `20261224200000` (`customers.search`, `jobs.customer_last_start`) and `20261224200100`
      (`jobs.search_jobs`), the two repos, `searchJobs` answers `jobSearchRowSchema`, `pnpm contract`
- [ ] 4. Green, phone, after #901 is in `pre-develop`: "Lately", quote and notes, jobs as list rows, the shared `Refused`
- [ ] 5. `supabase/AGENTS.md` (the new door, who gets quote and notes), measure the bundle
- [ ] 6. `pnpm verify` and `test:db` green, `db-reviewer`, `security-reviewer`, `spec-verifier`, `code-reviewer`, retro, PR ready
